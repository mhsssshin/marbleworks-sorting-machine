import { expect, Page, test } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const PAGE = pathToFileURL(resolve('dist/index.html')).href;
interface State {
  mode: string; level: number; parts: { x: number; y: number; r: number }[]; tinkers: number; tinkerMode: boolean; paused: boolean; sorted: number;
  spilled: number; total: number; stars: number | null; rate: number; sol: [string, number, number, number, number][]; marbles: number; saves: number;
}
type Mw = {
  state(): State; toScreen(x: number, y: number): [number, number]; go(id: number): void; solve(): void; advance(n: number): void;
  setParts(p: unknown[]): void; save(): { coins: number; stars: Record<string, number>; daily: { rate: number; claimed: string } };
};
declare const __mw: Mw;

const MOCK = `
  window.sdkLog = [];
  const log = (n) => () => { window.sdkLog.push(n); };
  const store = JSON.parse(sessionStorage.getItem('cloud') || '{}');
  window.CrazyGames = { SDK: {
    environment: 'local', init: async () => log('init')(),
    game: { loadingStart: log('loadingStart'), loadingStop: log('loadingStop'), gameplayStart: log('gameplayStart'), gameplayStop: log('gameplayStop'), happytime: log('happytime'), settings: {} },
    ad: { hasAdblock: async () => false, requestAd: (type, cb) => {
      window.sdkLog.push('ad:' + type);
      if (window.adMode === 'error') return setTimeout(() => cb.adError({ code: 'unfilled' }), 20);
      cb.adStarted(); setTimeout(() => cb.adFinished(), 60);
    } },
    data: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; sessionStorage.setItem('cloud', JSON.stringify(store)); } },
    user: { systemInfo: { locale: 'en-US' } },
  } };`;

/** A player who has poured before: a first visit skips the title and starts on level 1. */
const RETURNING = `try { if (!localStorage.getItem('marbleworks_save_v1')) localStorage.setItem('marbleworks_save_v1', JSON.stringify({ v: 2, rev: 0, stats: { runs: 1 }, stars: { 1: 3 } })); } catch {}`;

async function open(page: Page, sdk: 'offline' | 'mock' = 'offline', query = '?e2e&lang=en'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/^https?:/, (r) => (sdk === 'mock' && r.request().url().includes('crazygames-sdk-v3') ? r.fulfill({ contentType: 'text/javascript', body: MOCK }) : r.abort()));
  await page.addInitScript(RETURNING);
  await page.goto(PAGE + query);
  await page.waitForSelector('#build');
  return errors;
}
const state = (page: Page): Promise<State> => page.evaluate(() => __mw.state());
const sdkLog = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { sdkLog: string[] }).sdkLog);

/** Every visible HUD block, the board and all buttons: on screen and not on top of each other. */
async function noOverlap(page: Page): Promise<void> {
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const b = (__mw.state() as unknown as { layout: { board: { x: number; y: number; w: number; h: number } } }).layout.board;
    const rects: [string, number, number, number, number][] = [['board', b.x, b.y, b.x + b.w, b.y + b.h]];
    const add = (n: string, e: Element): void => {
      const r = e.getBoundingClientRect();
      if (r.width) rects.push([n, r.left, r.top, r.right, r.bottom]);
    };
    for (const s of ['#pause', '#title', '#stats', '#mute', '#tray']) add(s, document.querySelector(s)!);
    document.querySelectorAll('#actions button').forEach((e) => add('#' + e.id, e));
    for (const r of rects) if (r[1] < -0.5 || r[2] < -0.5 || r[3] > innerWidth + 0.5 || r[4] > innerHeight + 0.5) out.push(r[0] + ' is cut off');
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const [p, q] = [rects[i], rects[j]];
        if (p[1] < q[3] - 1 && q[1] < p[3] - 1 && p[2] < q[4] - 1 && q[2] < p[4] - 1) out.push(p[0] + ' overlaps ' + q[0]);
      }
    const tray = document.querySelector('#tray')!.getBoundingClientRect();
    document.querySelectorAll('#tray .item').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.left < tray.left || r.right > tray.right || r.top < tray.top || r.bottom > tray.bottom) out.push('tray item outside the tray');
    });
    for (const s of ['#title b', '#title span', '#clock', '#rateText']) {
      const e = document.querySelector(s)!;
      if (e.scrollWidth > e.clientWidth + 1) out.push(s + ' text is cut: ' + e.textContent);
    }
    const card = document.querySelector('#stats')!;
    if (card.scrollHeight > card.clientHeight + 1) out.push('stats card overflows');
    return out;
  });
  expect(problems).toEqual([]);
}

async function dragPart(page: Page, key: string, wx: number, wy: number): Promise<void> {
  const from = (await page.locator(`[data-part=${key}]`).boundingBox())!;
  const to = await page.evaluate(([x, y]) => __mw.toScreen(x * 24, y * 24), [wx, wy]);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move((from.x + to[0]) / 2, (from.y + to[1]) / 2, { steps: 4 });
  await page.mouse.move(to[0], to[1], { steps: 6 });
  await page.mouse.up();
}

test('title, level 1 by hand, pour, clear, next level', async ({ page }) => {
  const errors = await open(page);
  // the machine behind the title is already sorting
  const s0 = await state(page);
  expect(s0.mode).toBe('title');
  expect(s0.marbles).toBeGreaterThan(3);
  await expect.poll(async () => (await state(page)).sorted).toBeGreaterThan(s0.sorted);
  await expect(page.locator('#titleScreen button')).toHaveCount(2); // BUILD and the settings cog

  await page.click('#build');
  expect((await state(page)).level).toBe(1);
  await expect(page.locator('#hand')).toBeVisible();
  await expect(page.locator('#pour')).toBeDisabled();
  await noOverlap(page);

  // no ghost and no snapping onto an answer: the part stays where it was dropped, and that works
  expect(await page.evaluate(() => (__mw as unknown as { hintParts(): unknown[] }).hintParts())).toEqual([]);
  await dragPart(page, 'ramp', 10, 15);
  const s1 = await state(page);
  expect(s1.parts.map((p) => [p.x, p.y, p.r])).toEqual([[10, 15, 2]]);
  await page.click('#pour');
  expect((await state(page)).mode).toBe('run');
  await noOverlap(page);
  await expect(page.locator('#result')).toBeVisible({ timeout: 20000 });
  // the sheet dims the whole screen and sits in its middle
  const [dim, sheet, vp] = [(await page.locator('.modal').boundingBox())!, (await page.locator('#result').boundingBox())!, page.viewportSize()!];
  expect([dim.width, dim.height]).toEqual([vp.width, vp.height]);
  expect(Math.abs(sheet.y + sheet.height / 2 - vp.height / 2)).toBeLessThan(3);
  expect(sheet.y).toBeGreaterThanOrEqual(0);
  const s2 = await state(page);
  expect(s2.rate).toBe(1);
  expect(s2.stars).toBe(3);

  await page.click('#next');
  expect((await state(page)).level).toBe(2);
  await noOverlap(page);
  expect(errors).toEqual([]);

  // progress survives a reload without the SDK
  await page.reload();
  await page.waitForSelector('#build');
  expect(await page.evaluate(() => __mw.save().stars)).toEqual({ 1: 3 });
  await expect(page.locator('#m-levels')).toBeVisible();
});

test('HUD never overlaps, in build, run, tinker and at every text size', async ({ page }) => {
  await open(page);
  for (const id of [2, 20, 36, 55, 73, 80]) {
    await page.evaluate((n) => {
      __mw.go(n);
      (document.querySelector('#np-ok') as HTMLElement | null)?.click();
    }, id);
    await page.waitForTimeout(80);
    await noOverlap(page);
    await page.evaluate(() => __mw.solve());
    await page.waitForTimeout(60);
    await noOverlap(page);
    await page.click('#pour');
    await page.waitForTimeout(60);
    await noOverlap(page);
    await page.click('#tinker');
    await page.waitForTimeout(60);
    await noOverlap(page);
  }
  for (const scale of ['115%', '130%']) {
    await page.click('#pause');
    await page.click('#p-settings');
    await page.click('#o-scale');
    await expect(page.locator('#o-scale')).toHaveText(scale);
    await page.click('[data-close]');
    await page.waitForTimeout(60);
    await noOverlap(page);
  }
});

test('build tools: place, turn, undo, delete, tap-to-place', async ({ page }) => {
  await open(page);
  await page.evaluate(() => __mw.go(3));
  await dragPart(page, 'ramp', 13, 12);
  const r = (await state(page)).parts[0].r;
  await page.click('#rot-cw');
  expect((await state(page)).parts[0].r).toBe((r + 1) % 24);
  await page.click('#undo');
  expect((await state(page)).parts[0].r).toBe(r);
  // one tap on a tray item places the part, no second tap on the board
  await page.click('[data-part=ramp]');
  expect((await state(page)).parts).toHaveLength(2);
  await page.click('#remove');
  expect((await state(page)).parts).toHaveLength(1);
  // dropping on another part snaps beside it or is refused, never overlaps
  await dragPart(page, 'ramp', 13, 12);
  const parts = (await state(page)).parts;
  expect(new Set(parts.map((q) => q.x + ',' + q.y)).size).toBe(parts.length);
});

test('tinker turns a failing machine into a SAVE', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    __mw.go(4);
    __mw.solve();
    const s = __mw.state().parts;
    __mw.setParts(s.map((q) => ({ ...q, r: (q.r + 1) % 24 })));
  });
  await page.waitForTimeout(80);
  await page.click('#pour');
  await page.evaluate(() => __mw.advance(90));
  await page.click('#tinker');
  expect((await state(page)).tinkerMode).toBe(true);
  await page.click('#rot-ccw');
  expect((await state(page)).tinkers).toBe(1);
  await page.click('#tinker');
  await page.evaluate(() => __mw.advance(200));
  expect((await state(page)).saves).toBe(1);
});

test('a bad machine jams, shows no penalty screen before the gag, and retry keeps the parts', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    __mw.go(5);
    __mw.setParts([{ t: 'ramp', c: -1, x: 13, y: 20, r: 0 }]);
  });
  await page.waitForTimeout(80);
  await page.click('#pour');
  await page.evaluate(() => __mw.advance(3000));
  await page.waitForTimeout(400);
  await expect(page.locator('#result')).toHaveCount(0);
  await expect(page.locator('#result')).toBeVisible();
  expect((await state(page)).stars).toBe(0);
  await page.click('#retry');
  expect((await state(page)).parts).toHaveLength(1);
  await expect(page.locator('#hint')).toBeVisible();
});

test('SDK v3: lifecycle, cloud save, rewarded and midgame ads', async ({ page }) => {
  const errors = await open(page, 'mock');
  await expect.poll(() => sdkLog(page)).toEqual(['init', 'loadingStart', 'loadingStop']);
  await page.evaluate(() => {
    __mw.go(6);
    __mw.solve();
  });
  await page.waitForTimeout(80);
  expect((await sdkLog(page)).pop()).toBe('gameplayStart');

  // two extra ramps for an ad
  const before = await page.locator('[data-part=ramp] .badge').textContent();
  await page.click('#extra');
  expect((await sdkLog(page)).pop()).toBe('gameplayStop');
  const [a, b] = [await page.locator('#offer-ad').boundingBox(), await page.locator('#offer-alt').boundingBox()];
  expect([Math.round(a!.width), Math.round(a!.height)]).toEqual([Math.round(b!.width), Math.round(b!.height)]);
  await page.click('#offer-ad');
  await expect(page.locator('#offer')).toHaveCount(0);
  await expect(page.locator('[data-part=ramp] .badge')).toHaveText(String(Number(before) + 2));
  expect(await sdkLog(page)).toContain('ad:rewarded');
  expect((await sdkLog(page)).pop()).toBe('gameplayStart');

  // three cleared levels, then a midgame ad between levels only
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => __mw.solve());
    await page.waitForTimeout(60);
    await page.click('#pour');
    await page.evaluate(() => __mw.advance(4000));
    await expect(page.locator('#result')).toBeVisible();
    expect((await sdkLog(page)).filter((x) => x === 'ad:midgame')).toHaveLength(0);
    if (i === 0) expect(await sdkLog(page)).toContain('happytime');
    await page.click('#next');
    await expect(page.locator('#result')).toHaveCount(0);
    await page.evaluate(() => (document.querySelector('#np-ok') as HTMLElement | null)?.click());
  }
  expect((await sdkLog(page)).filter((x) => x === 'ad:midgame')).toHaveLength(1);

  // the cloud copy alone restores progress
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('#build');
  expect(await page.evaluate(() => __mw.save().stars[6])).toBe(3);
  expect(errors).toEqual([]);
});

test('ad failure keeps an equal alternative and the game goes on', async ({ page }) => {
  await open(page, 'mock');
  await page.evaluate(() => {
    (window as unknown as { adMode: string }).adMode = 'error';
    __mw.go(6);
    __mw.save().coins = 500;
  });
  await page.waitForTimeout(80);
  await page.click('#extra');
  await page.click('#offer-ad');
  await expect(page.locator('#offer-ad')).toBeDisabled();
  await expect(page.locator('#offer-ad')).toContainText('AD UNAVAILABLE');
  await page.click('#offer-alt');
  expect(await page.evaluate(() => __mw.save().coins)).toBe(350);
  expect((await state(page)).paused).toBe(false);
});

test('menus: levels, workshop, blueprint, daily, mute and locale', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => {
    __mw.go(10);
    __mw.solve();
    __mw.save().coins = 1000;
  });
  await page.waitForTimeout(80);
  await page.click('#pour');
  await page.evaluate(() => __mw.advance(4000));
  await page.click('#save-bp');
  await page.click('#next');
  await page.click('#pause');
  await page.click('#p-menu');
  await page.click('#m-workshop');
  await page.click('[data-buy=tinker]');
  await expect(page.locator('[data-buy=tinker]')).toContainText('600');
  await page.click('[data-tab=gal]');
  const code = await page.locator('.tile input').inputValue();
  await page.click('[data-tab=cod]');
  await page.click('[data-tab=gal]');
  await page.fill('#bp-in', 'Mnonsense');
  await page.click('#bp-load');
  await expect(page.locator('#toast')).toBeVisible();
  await page.fill('#bp-in', code);
  await page.click('#bp-load');
  const s = await state(page);
  expect([s.level, s.parts.length]).toEqual([10, s.sol.length]);

  await page.click('#mute');
  await expect(page.locator('#mute')).toHaveAttribute('aria-pressed', 'true');
  await page.click('#pause');
  await page.click('#p-levels');
  await page.click('[data-lv="4"]');
  expect((await state(page)).level).toBe(4);

  await page.click('#pause');
  await page.click('#p-menu');
  await page.click('#m-daily');
  await page.click('#d-play');
  expect((await state(page)).level).toBe(0);
  await page.evaluate(() => __mw.solve());
  await page.waitForTimeout(60);
  await noOverlap(page);
  await page.click('#pour');
  await page.evaluate(() => __mw.advance(5000));
  await expect(page.locator('#result')).toBeVisible();
  expect(await page.evaluate(() => __mw.save().daily.rate)).toBeGreaterThanOrEqual(0.9);

  await page.goto(PAGE + '?e2e&lang=ko');
  await expect(page.locator('#build')).toHaveText('만들기');
  expect(errors).toEqual([]);
});

test('real touch: drag from the tray and turn with two fingers', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'touch screens only');
  await open(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: [number, number][]): Promise<unknown> =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await page.evaluate(() => __mw.go(3));
  const from = (await page.locator('[data-part=ramp]').boundingBox())!;
  const s: [number, number] = [from.x + from.width / 2, from.y + from.height / 2];
  const to = await page.evaluate(() => __mw.toScreen(13 * 24, 14 * 24));
  // the part floats 46 px above the finger
  const end: [number, number] = [to[0], to[1] + 46];
  await touch('touchStart', [s]);
  for (let i = 1; i <= 8; i++) await touch('touchMove', [[s[0] + ((end[0] - s[0]) * i) / 8, s[1] + ((end[1] - s[1]) * i) / 8]]);
  await touch('touchEnd', []);
  const p = (await state(page)).parts;
  expect(p.map((q) => [q.x, q.y])).toEqual([[13, 14]]);

  const at = (deg: number): [number, number][] => {
    const a = (deg * Math.PI) / 180;
    return [[to[0] - 50 * Math.cos(a), to[1] - 50 * Math.sin(a)], [to[0] + 50 * Math.cos(a), to[1] + 50 * Math.sin(a)]];
  };
  await touch('touchStart', [at(0)[0]]);
  await touch('touchStart', at(0));
  for (let d = 5; d <= 48; d += 4) await touch('touchMove', at(d));
  await touch('touchEnd', []);
  const q = (await state(page)).parts;
  expect([q[0].x, q[0].y]).toEqual([13, 14]);
  expect((q[0].r - p[0].r + 24) % 24).toBeGreaterThanOrEqual(2);
  expect(await page.evaluate(() => [visualViewport!.scale, scrollY])).toEqual([1, 0]);
});

test('the HUD clock fits its card on in-between window sizes', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'sizes are set here');
  await open(page);
  for (const [w, h, scale] of [[1024, 768, 1], [800, 600, 1], [700, 500, 1.3], [960, 540, 1.3], [1100, 620, 1.3]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate((k) => {
      (__mw.save() as unknown as { settings: { scale: number } }).settings.scale = k;
      __mw.go(12);
      dispatchEvent(new Event('resize'));
    }, scale);
    await page.waitForTimeout(150);
    const cut = await page.evaluate(() => {
      const r = document.createRange();
      r.selectNodeContents(document.querySelector('#clock')!);
      const text = r.getBoundingClientRect();
      const card = document.querySelector('#stats')!.getBoundingClientRect();
      return text.left < card.left || text.right > card.right - 3;
    });
    expect(cut, `${w}x${h} at ${scale}`).toBe(false);
    await noOverlap(page);
  }
});

// ---------------------------------------------------------------- v1.1 daily ranking + difficulty help
type Mw11 = Mw & { runPost(): string; freeTinker(): boolean; starSummary(): { level: number; runs: number; s0: number }[] };
const mw11 = (page: Page) => ({
  runPost: () => page.evaluate(() => (__mw as Mw11).runPost()),
  freeTinker: () => page.evaluate(() => (__mw as Mw11).freeTinker()),
});

async function playDaily(page: Page): Promise<void> {
  await page.evaluate(() => (__mw as unknown as { openDaily(): void }).openDaily());
}

test('daily ranking offline (file://, no SDK): local best only, no form, zero network requests', async ({ page }) => {
  const reqs: string[] = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().includes('crazygames-sdk-v3')) reqs.push(r.url()); });
  const errors = await open(page);
  await playDaily(page);
  await expect(page.locator('#rankBox')).toHaveAttribute('data-state', 'local');
  await expect(page.locator('#rankBox')).toContainText('No score of yours today yet');
  await page.click('#d-play');
  await page.evaluate(() => __mw.solve());
  await page.waitForTimeout(60);
  await page.click('#pour');
  await page.evaluate(() => __mw.advance(5000));
  await expect(page.locator('#result #rankBox')).toHaveAttribute('data-state', 'local');
  await expect(page.locator('#result #rankBox')).toContainText('Your best today');
  await expect(page.locator('#nick')).toHaveCount(0);
  expect(reqs).toEqual([]);
  expect(errors).toEqual([]);
});

test('daily ranking online (mocked): Top 20 of today, post once with a remembered nickname, skip always there', async ({ page }) => {
  const errors = await open(page, 'offline', '?e2e&lang=en&lb=on');
  const rows = Array.from({ length: 20 }, (_, i) => ({ nickname: i === 3 ? '<b>x</b>' : 'P' + i, score: 5000 - i * 200, wave: 90, created_at: '2026-12-19T01:00:00Z' }));
  const calls: { method: string; url: string; body: string | null; key: string | undefined }[] = [];
  await page.route(/supabase\.co/, (r) => {
    const q = r.request();
    calls.push({ method: q.method(), url: q.url(), body: q.postData(), key: q.headers().apikey });
    return q.method() === 'POST' ? r.fulfill({ status: 201, body: '' }) : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
  });
  await playDaily(page);
  await expect(page.locator('#rankBox')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#rankBox ol.lb li')).toHaveCount(20);
  await expect(page.locator('#rankBox ol.lb li').nth(3)).toContainText('<b>x</b>'); // text, never HTML
  const get = new URL(calls[0].url);
  expect([calls[0].method, get.searchParams.get('game_slug'), get.searchParams.get('mode'), calls[0].key]).toEqual(['GET', 'eq.marbleworks', 'eq.daily', 'sb_publishable_B2SaieIHhmnwywknUGgorA_pkfm-Fwh']);
  await page.click('#d-play');
  await page.evaluate(() => __mw.solve());
  await page.waitForTimeout(60);
  await page.click('#pour');
  await page.evaluate(() => __mw.advance(5000));
  await expect(page.locator('#result #nick')).toBeVisible();
  await expect(page.locator('#result')).toContainText('Only your nickname and score are saved');
  await expect(page.locator('#lb-post')).toBeDisabled();
  await page.fill('#nick', '   ');
  await expect(page.locator('#lb-post')).toBeDisabled();
  await page.fill('#nick', '  Marble Max  ');
  await page.press('#nick', 'r'); // typing never reaches the game keys (R = retry on the result)
  await page.fill('#nick', '  Marble Max  ');
  await page.click('#lb-post');
  await expect(page.locator('#result .rank .ok')).toBeVisible();
  const posts = calls.filter((c) => c.method === 'POST');
  expect(posts).toHaveLength(1);
  const body = JSON.parse(posts[0].body!);
  expect([body.game_slug, body.mode, body.nickname, body.score > 0, body.wave >= 90]).toEqual(['marbleworks', 'daily', 'Marble Max', true, true]);
  expect(await mw11(page).runPost()).toBe('sent');
  await expect(page.locator('#lb-post')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('marbleworks.lb.nick'))).toBe('Marble Max');

  // next daily run: the nickname is remembered, and skip closes the form without a request
  await page.click('#retry');
  await page.evaluate(() => __mw.solve());
  await page.waitForTimeout(60);
  await page.click('#pour');
  await page.evaluate(() => __mw.advance(5000));
  await expect(page.locator('#nick')).toHaveValue('Marble Max');
  await page.click('#lb-skip');
  await expect(page.locator('#nick')).toHaveCount(0);
  expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('daily ranking: a failing or hanging endpoint falls back quietly and the game goes on', async ({ page }) => {
  const errors = await open(page, 'offline', '?e2e&lang=en&lb=on');
  await page.route(/supabase\.co/, (r) => r.fulfill({ status: 500, body: 'x' }));
  await playDaily(page);
  await expect(page.locator('#rankBox')).toHaveAttribute('data-state', 'failed');
  await expect(page.locator('#rankBox')).toContainText('Ranking unavailable');
  await page.click('#d-play');
  expect((await state(page)).level).toBe(0);
  expect(errors).toEqual([]);
});

test('three misses in a row on a level offer one free Tinker (no ad); a clear resets the count', async ({ page }) => {
  const errors = await open(page, 'mock');
  await page.evaluate(() => {
    __mw.go(5);
    __mw.setParts([{ t: 'ramp', c: -1, x: 13, y: 20, r: 0 }]);
  });
  await page.waitForTimeout(80);
  for (let i = 1; i <= 3; i++) {
    await page.click('#pour');
    await page.evaluate(() => __mw.advance(3000));
    await expect(page.locator('#result')).toBeVisible({ timeout: 8000 });
    expect((await state(page)).stars).toBe(0);
    await expect(page.locator('#assist')).toHaveCount(i === 3 ? 1 : 0);
    if (i < 3) await page.click('#retry');
  }
  expect(await page.evaluate(() => __mw.save() as unknown as { failStreak: Record<string, number> })).toMatchObject({ failStreak: { 5: 3 } });
  const adsBefore = (await sdkLog(page)).filter((x) => x.startsWith('ad:')).length;
  await page.click('#assist-take');
  await expect(page.locator('#assist-take')).toBeDisabled();
  expect(await mw11(page).freeTinker()).toBe(true);
  await page.click('#retry');
  const base = await page.evaluate(() => { __mw.solve(); return 0; });
  await page.waitForTimeout(60);
  await page.click('#pour');
  const s = await state(page);
  expect(s.tinkers).toBeGreaterThanOrEqual(2); // the level's charges + the free one
  expect(await mw11(page).freeTinker()).toBe(false);
  expect((await sdkLog(page)).filter((x) => x.startsWith('ad:')).length).toBe(adsBefore);
  await page.evaluate(() => __mw.advance(5000));
  await expect(page.locator('#result')).toBeVisible();
  expect((await state(page)).stars).toBeGreaterThan(0);
  const sv = await page.evaluate(() => __mw.save() as unknown as { failStreak: Record<string, number>; starLog: Record<string, number[]> });
  expect(sv.failStreak['5']).toBeUndefined();
  expect(sv.starLog['5'][0]).toBe(3);
  expect(base).toBe(0);
  expect(errors).toEqual([]);
});

test('HUD hint ad: one hint step per ad, then a minute of cooldown; a note without an ad', async ({ page }) => {
  const errors = await open(page, 'mock');
  for (const id of [1, 0]) {
    if (id) await page.evaluate((n) => __mw.go(n), id);
    else {
      await page.evaluate(() => (__mw as unknown as { openDaily(): void }).openDaily());
      await page.click('#d-play');
    }
    await expect(page.locator('#pour')).toBeVisible();
    await expect(page.locator('#adhint')).toHaveCount(0);
  }
  await page.evaluate(() => {
    __mw.go(12);
    (document.querySelector('#np-ok') as HTMLElement | null)?.click();
  });
  await page.waitForTimeout(80);
  await noOverlap(page);
  await page.evaluate(() => ((window as unknown as { adMode: string }).adMode = 'error'));
  await page.click('#adhint');
  await expect(page.locator('#toast')).toContainText('free hint');
  // after the failed ad the button stays, dimmed, and asks for no further ad
  await expect(page.locator('#adhint')).toHaveClass(/noad/);
  await page.click('#adhint');
  expect((await sdkLog(page)).filter((x) => x === 'ad:rewarded')).toHaveLength(1);

  await page.reload();
  await page.waitForSelector('#build');
  await page.evaluate(() => __mw.go(12));
  await page.evaluate(() => (document.querySelector('#np-ok') as HTMLElement | null)?.click());
  const ghosts = () => page.evaluate(() => (__mw as unknown as { hintParts(): unknown[] }).hintParts().length);
  expect(await ghosts()).toBe(0);
  await page.click('#adhint');
  // step 1 is a direction only: a sentence and a lit area, no ghost part
  await expect(page.locator('#note-hint')).toContainText('Hint 1');
  await expect(page.locator('#note-hint')).toContainText('max ★★');
  expect(await ghosts()).toBe(0);
  await expect(page.locator('#adhint')).toBeDisabled();
  await expect(page.locator('#adhint .badge')).toHaveText(/^\d+s$/);
  await noOverlap(page);
  expect(errors).toEqual([]);
});

// ---------------------------------------------------------------- portal feedback: hints, failure marks, 30 s, packs
type MwFb = Mw & { hintParts(): { x: number; y: number }[]; hintStage(): number; diag(): { missed: number } | null };
const fb = (page: Page) => ({
  ghosts: () => page.evaluate(() => (__mw as MwFb).hintParts()),
  stage: () => page.evaluate(() => (__mw as MwFb).hintStage()),
  missed: () => page.evaluate(() => (__mw as MwFb).diag()?.missed ?? 0),
});
const BAD_RAMP = [{ t: 'ramp', c: -1, x: 13, y: 20, r: 0 }];
const shot = (page: Page, project: string, name: string): Promise<unknown> =>
  process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${project}-${name}.png` }) : Promise.resolve();

/** the sheet, its buttons and its text are on screen and nothing is cut sideways */
async function sheetFits(page: Page): Promise<void> {
  const bad = await page.evaluate(() => {
    const out: string[] = [];
    const sheet = document.querySelector('.sheet')!;
    const r = sheet.getBoundingClientRect();
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push('sheet off screen');
    if (sheet.scrollWidth > sheet.clientWidth + 1) out.push('sheet cut sideways');
    sheet.querySelectorAll('.row2 > button').forEach((b) => {
      const q = b.getBoundingClientRect();
      if (q.top < r.top || q.bottom > r.bottom || q.bottom > innerHeight) out.push(b.id + ' needs scrolling');
      if (b.scrollWidth > b.clientWidth + 1) out.push(b.id + ' text cut');
    });
    return out;
  });
  expect(bad).toEqual([]);
}

async function missOnce(page: Page): Promise<void> {
  await page.evaluate((p) => __mw.setParts(p), BAD_RAMP);
  await page.waitForTimeout(60);
  await page.click('#pour');
  await page.evaluate(() => __mw.advance(3000));
  await expect(page.locator('#result')).toBeVisible({ timeout: 8000 });
}

test('first visit: straight onto level 1, 20 marbles sorted within 30 seconds, with either part', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/^https?:/, (r) => r.abort());
  const t0 = Date.now();
  await page.goto(PAGE + '?e2e&lang=en');
  await page.waitForSelector('[data-part=ramp]');
  expect(Date.now() - t0, 'something to drag within 5 s').toBeLessThan(5000);
  expect([(await state(page)).mode, (await state(page)).level]).toEqual(['build', 1]);
  await expect(page.locator('[data-part=funnel]')).toBeVisible();
  await expect(page.locator('#hand')).toBeVisible();
  await noOverlap(page);
  await shot(page, info.project.name, 'level1');
  await dragPart(page, 'ramp', 9, 11);
  await page.click('#pour');
  // real time, no test stepping
  await expect.poll(async () => (await state(page)).sorted, { timeout: 25000 }).toBeGreaterThanOrEqual(20);
  const seconds = (Date.now() - t0) / 1000;
  info.annotations.push({ type: 'first-20-marbles', description: seconds.toFixed(1) + ' s from navigation' });
  console.log(`[${info.project.name}] 20 marbles sorted ${seconds.toFixed(1)} s after navigation`);
  expect(seconds).toBeLessThan(30);
  await expect(page.locator('#result')).toBeVisible({ timeout: 20000 });
  expect((await state(page)).stars).toBe(3);
  // first clear plants the return reasons the title card cannot show on this path
  await expect(page.locator('#notes')).toContainText('Pack 1');
  await expect(page.locator('#notes')).toContainText('Daily puzzle: clear level 8');
  await sheetFits(page);

  // the other choice: the funnel
  await page.click('#retry');
  await page.click('#clear');
  await dragPart(page, 'funnel', 9, 10);
  await page.click('#pour');
  await page.evaluate(() => __mw.advance(3000));
  await expect(page.locator('#result')).toBeVisible();
  expect((await state(page)).stars).toBe(3);
  expect(errors).toEqual([]);
});

test('a miss shows where it went wrong and one tap returns to the same machine', async ({ page }, info) => {
  const errors = await open(page);
  await page.evaluate(() => __mw.go(5));
  await missOnce(page);
  await expect(page.locator('#why-text')).toContainText('marbles');
  await expect(page.locator('#why .good')).toContainText('right box');
  await expect(page.locator('#why .legend')).toContainText('✕ lost');
  // the map really has the error colour on it
  const red = await page.locator('#why canvas').evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 220) < 8 && Math.abs(d[i + 1] - 38) < 8 && Math.abs(d[i + 2] - 38) < 8) n++;
    return n;
  });
  expect(red).toBeGreaterThan(100);
  await expect(page.locator('#retry')).toContainText('FIX MACHINE');
  await sheetFits(page);
  await shot(page, info.project.name, 'miss');

  await page.click('#retry');
  const s = await state(page);
  expect([s.mode, s.parts.length]).toEqual(['build', 1]);
  expect(await fb(page).missed()).toBeGreaterThan(0);
  await expect(page.locator('#note-loss')).toContainText('✕');
  const note = (await page.locator('#note-loss').boundingBox())!;
  expect(note.x).toBeGreaterThanOrEqual(0);
  expect(note.x + note.width).toBeLessThanOrEqual(page.viewportSize()!.width + 0.5);
  await shot(page, info.project.name, 'fixing');
  // the sentence goes away once the player starts fixing
  await dragPart(page, 'funnel', 8, 8);
  await expect(page.locator('#note-loss')).toBeHidden();
  await noOverlap(page);
  await page.click('#pour');
  expect(await fb(page).missed()).toBe(0);
  expect(errors).toEqual([]);
});

test('hints come in three steps and lower the stars; leaving the level does not reset them', async ({ page }, info) => {
  const errors = await open(page);
  await page.evaluate(() => __mw.go(5));
  await expect(page.locator('#hint')).toHaveCount(0);
  await missOnce(page);
  await page.click('#retry');
  await expect(page.locator('#hint .badge')).toHaveText('★★');
  await page.click('#hint');
  expect([await fb(page).stage(), (await fb(page).ghosts()).length]).toEqual([1, 0]);
  await expect(page.locator('#note-hint')).toContainText('Hint 1: a');
  // one free step per miss
  await expect(page.locator('#hint')).toHaveCount(0);
  await noOverlap(page);
  await shot(page, info.project.name, 'hint1');

  await missOnce(page);
  await page.click('#retry');
  await page.click('#hint');
  const [rough, sol] = [await fb(page).ghosts(), (await state(page)).sol];
  expect([await fb(page).stage(), rough.length]).toEqual([2, 1]);
  expect(sol.map((q) => q[2] + ',' + q[3])).not.toContain(rough[0].x + ',' + rough[0].y);
  await expect(page.locator('#hint')).toHaveCount(0);
  await shot(page, info.project.name, 'hint2');

  await missOnce(page);
  await page.click('#retry');
  await page.click('#hint');
  await page.evaluate(() => __mw.setParts([]));
  await page.waitForTimeout(60);
  expect((await fb(page).ghosts()).length).toBe(sol.length);
  await shot(page, info.project.name, 'hint3');

  // leave and come back: the steps are still used
  await page.reload();
  await page.waitForSelector('#build');
  await page.evaluate(() => __mw.go(5));
  expect(await fb(page).stage()).toBe(3);
  await page.evaluate(() => __mw.solve());
  await page.waitForTimeout(60);
  await page.click('#pour');
  await page.evaluate(() => __mw.advance(5000));
  await expect(page.locator('#result')).toBeVisible();
  expect((await state(page)).stars).toBe(1);
  await expect(page.locator('#notes')).toContainText('Hint used: max\u00a0★');
  await sheetFits(page);
  // nothing below the fold, the blueprint link included
  expect(await page.locator('#result').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
  await shot(page, info.project.name, 'capped');
  // the next level is open, and a later visit to this one starts clean
  await page.click('#next');
  expect((await state(page)).level).toBe(6);
  await page.evaluate(() => __mw.go(5));
  expect(await fb(page).stage()).toBe(0);
  expect(errors).toEqual([]);
});

test('title goals, level packs and three-star rewards', async ({ page }, info) => {
  const errors = await open(page);
  await page.evaluate(() => {
    const s = __mw.save();
    for (let i = 1; i <= 8; i++) s.stars[i] = 3;
    s.stars[9] = 2;
    __mw.go(10);
  });
  await page.click('#pause');
  await page.click('#p-menu');
  await expect(page.locator('#goal-daily')).toContainText("Today's puzzle");
  await expect(page.locator('#goal-three')).toContainText('2 more');
  await expect(page.locator('#goal-pack')).toContainText('Pack 2');
  const goals = (await page.locator('#goals').boundingBox())!;
  for (const other of ['#build', '#corner .btn >> nth=0', '#m-settings', '.logo']) {
    const o = (await page.locator(other).boundingBox())!;
    expect(goals.x < o.x + o.width - 1 && o.x < goals.x + goals.width - 1 && goals.y < o.y + o.height - 1 && o.y < goals.y + goals.height - 1, 'goals overlap ' + other).toBe(false);
  }
  expect(goals.x >= 0 && goals.x + goals.width <= page.viewportSize()!.width).toBe(true);
  await shot(page, info.project.name, 'title');

  await page.click('#goal-three');
  await expect(page.locator('#levelSheet .packbar')).toHaveCount(5);
  await expect(page.locator('#levelSheet')).toContainText('All cleared');
  await expect(page.locator('#three')).toContainText('2 more for +150');
  await expect(page.locator('#three')).toBeInViewport();
  await expect(page.locator('#lv-daily')).toBeInViewport();
  // progress from before this version is paid once: pack cleared, star goal, five three-star levels
  expect(await page.evaluate(() => __mw.save().coins)).toBe(650);
  await sheetFits(page);
  await shot(page, info.project.name, 'levels');
  await page.click('#lv-daily');
  await expect(page.locator('#d-play')).toBeVisible();
  expect(errors).toEqual([]);
});

test('dev summary: ?dev and the ` key list stars per level, most failed first', async ({ page }) => {
  const errors = await open(page, 'offline', '?e2e&lang=en&dev');
  await page.evaluate(() => {
    const s = __mw.save() as unknown as { starLog: Record<string, number[]> };
    s.starLog = { 4: [0, 0, 1, 3], 12: [5, 1, 0, 0] };
    __mw.go(3);
  });
  await page.keyboard.press('Backquote');
  await expect(page.locator('#devStars')).toBeVisible();
  await expect(page.locator('#devStars table.dev tr').nth(1)).toContainText('12');
  expect(errors).toEqual([]);
});
