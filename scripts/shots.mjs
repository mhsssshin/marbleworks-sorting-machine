// Dev helper: screenshots of the built game. node scripts/shots.mjs <outdir> [name-filter]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const out = process.argv[2];
const filter = process.argv[3] ?? '';
mkdirSync(out, { recursive: true });
const url = pathToFileURL(resolve('dist/index.html')).href + '?e2e&lang=en';
const V = { desk: [1280, 720], port: [390, 844], land: [844, 390], small: [360, 640], crazy: [821, 462] };
const browser = await chromium.launch();
const S = {
  title: async (p) => { await p.waitForTimeout(2500); },
  lv1: async (p) => { await p.click('#build'); await p.waitForTimeout(900); },
  build: async (p) => { await p.evaluate(() => { __mw.go(36); document.querySelector('#np-ok')?.click(); }); await p.evaluate(() => __mw.solve()); await p.waitForTimeout(300); const q = await p.evaluate(() => { const s = __mw.state().parts[0]; return __mw.toScreen(s.x * 24, s.y * 24); }); await p.mouse.click(q[0], q[1]); await p.waitForTimeout(200); },
  run: async (p) => { await p.evaluate(() => { __mw.go(36); __mw.solve(); }); await p.waitForTimeout(100); await p.click('#pour'); await p.evaluate(() => __mw.advance(560)); await p.waitForTimeout(600); },
  works: async (p) => { await p.evaluate(() => { __mw.go(55); __mw.solve(); }); await p.waitForTimeout(100); await p.click('#pour'); await p.evaluate(() => __mw.advance(700)); await p.click('#tinker'); await p.waitForTimeout(400); },
  jam: async (p) => { await p.evaluate(() => { __mw.go(23); __mw.setParts([{ t: 'ramp', c: -1, x: 14, y: 12, r: 2 }]); }); await p.waitForTimeout(100); await p.click('#pour'); await p.evaluate(() => __mw.advance(3000)); await p.waitForTimeout(1300); },
  result: async (p) => { await p.evaluate(() => { __mw.go(21); document.querySelector('#np-ok')?.click(); __mw.solve(); }); await p.waitForTimeout(100); await p.click('#pour'); await p.evaluate(() => __mw.advance(3000)); await p.waitForTimeout(2600); },
  levels: async (p) => { await p.evaluate(() => __mw.go(30)); await p.waitForTimeout(100); await p.click('#pause'); await p.click('#p-levels'); await p.waitForTimeout(400); },
  shop: async (p) => { await p.evaluate(() => { __mw.go(9); __mw.save().coins = 900; document.querySelector('#np-ok')?.click(); }); await p.waitForTimeout(100); await p.click('#pause'); await p.click('#p-menu'); await p.click('#m-workshop'); await p.waitForTimeout(400); },
};
for (const [vn, [width, height]] of Object.entries(V))
  for (const [sn, fn] of Object.entries(S)) {
    const name = `${vn}-${sn}`;
    if (filter && !new RegExp(filter).test(name)) continue;
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: vn === 'desk' ? 1 : 2, reducedMotion: 'reduce', hasTouch: vn !== 'desk' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log(name, 'ERR', e.message));
    await p.route('https://**', (r) => r.abort());
    await p.goto(url);
    await p.waitForSelector('#build');
    try { await fn(p); } catch (e) { console.log(name, e.message.split('\n')[0]); }
    await p.screenshot({ path: `${out}/${name}.png` });
    await ctx.close();
  }
await browser.close();
