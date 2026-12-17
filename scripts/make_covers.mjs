// npm run covers: renders scripts/cover_entry.ts to store_assets/*.png, at 2x, then scaled down for clean edges.
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const OUT = 'store_assets';
mkdirSync(OUT + '/src', { recursive: true });
const js = (await build({ entryPoints: ['scripts/cover_entry.ts'], bundle: true, write: false, format: 'iife', target: 'es2020', loader: { '.webp': 'dataurl' } })).outputFiles[0].text;
const font = readFileSync('node_modules/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2').toString('base64');
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => { throw e; });
await page.setContent(`<style>@font-face{font-family:"Lilita One";src:url(data:font/woff2;base64,${font})}</style>`);
await page.addScriptTag({ content: js });
await page.evaluate(() => Promise.all([document.fonts.load('40px "Lilita One"'), window.loadArt()]));
for (const [scene, file, w, h] of [
  ['landscape', 'cover_landscape_1920x1080.png', 1920, 1080],
  ['square', 'cover_square_800x800.png', 800, 800],
  ['portrait', 'cover_portrait_800x1200.png', 800, 1200],
  ['portrait', 'src/cover_portrait_1080x1620.png', 1080, 1620], // first frame of the portrait video
]) {
  const url = await page.evaluate(([n, W, H]) => {
    const big = window.drawCover(n, (W * 2) / { landscape: 1920, square: 800, portrait: 800 }[n]);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(big, 0, 0, W, H);
    return c.toDataURL('image/png');
  }, [scene, w, h]);
  writeFileSync(`${OUT}/${file}`, Buffer.from(url.split(',')[1], 'base64'));
  console.log(`${OUT}/${file}`);
}
await browser.close();
