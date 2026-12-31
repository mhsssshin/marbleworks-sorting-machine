// Single-file build check: dist/index.html may only point at the URLs below, and with the browser offline (or in the
// file:// build without the SDK) playing the Machine of the Day must not send a single network request.
// Usage: npm run build && npm run check:single
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** every external URL the build may contain */
export const ALLOWED = [
  'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  // optional daily ranking (src/core/leaderboard.ts): SELECT/INSERT on the shared table only
  'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards',
];
/** namespace identifiers inside inlined SVG / libraries: never requested */
const NAMESPACES = /^https?:\/\/(www\.w3\.org|reactjs\.org|fb\.me)\//;

const file = resolve('dist/index.html');
const html = readFileSync(file, 'utf8');
const found = new Set((html.match(/https?:\/\/[^\s"'`)<>\\]+/g) ?? []).map((u) => u.replace(/[.,;]+$/, '')));
const bad = [...found].filter((u) => !NAMESPACES.test(u) && !ALLOWED.includes(u));
const problems = [];
if (bad.length) problems.push('URLs outside the allow list: ' + bad.join(', '));
for (const u of ALLOWED) if (!found.has(u)) problems.push('allowed URL missing from the build (stale list?): ' + u);
const kb = Math.round(Buffer.byteLength(html) / 1024);
if (kb > 1536) problems.push(`single file ${kb} KB is over the 1.5 MB budget`);

const browser = await chromium.launch();
async function run(label, query, offline) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, offline, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const reqs = [];
  const errors = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().includes('crazygames-sdk-v3')) reqs.push(r.method() + ' ' + r.url()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(file).href + query);
  // a first visit starts on level 1 (part tray), later ones on the title
  await page.waitForSelector('#build, #tray .item');
  // the daily sheet with its ranking box, a daily run and its result screen
  await page.evaluate(() => window.__mw.openDaily());
  await page.waitForSelector('#rankBox');
  await page.click('#d-play');
  await page.evaluate(() => window.__mw.solve());
  await page.waitForTimeout(80);
  await page.click('#pour');
  await page.evaluate(() => window.__mw.advance(5000));
  await page.waitForSelector('#result #rankBox');
  await page.waitForTimeout(600);
  const state = await page.getAttribute('#result #rankBox', 'data-state');
  if (reqs.length) problems.push(`${label}: ${reqs.length} request(s): ${reqs.join(', ')}`);
  if (errors.length) problems.push(`${label}: page errors: ${errors.join(' | ')}`);
  if (state !== 'local') problems.push(`${label}: ranking box should show the local best only, got ${state}`);
  console.log(`${label}: ${reqs.length} requests, ranking box '${state}'`);
  await ctx.close();
}
await run('file:// build, no SDK', '?e2e&lang=en', false);
await run('browser offline, ranking forced on', '?e2e&lang=en&lb=on', true);
await browser.close();

console.log(`URLs in the build: ${[...found].filter((u) => !NAMESPACES.test(u)).join(', ')} · ${kb} KB`);
if (problems.length) {
  console.error('single_check FAILED\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log('single_check OK');
