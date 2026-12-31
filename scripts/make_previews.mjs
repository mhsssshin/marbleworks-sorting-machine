// npm run previews: records the built game frame by frame (virtual clock, no speed-up, no cursor) and encodes
// store_assets/preview_*.mp4. The cover is the first frame, as docs.crazygames.com/requirements/game-covers asks.
// Scenes: auto sorting, building, a tinker SAVE, a five-colour PERFECT POUR.
import { chromium } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = 'store_assets';
const TMP = OUT + '/.frames';
const FPS = 30;
const FF = process.env.FFMPEG ?? 'ffmpeg';
const HOLD = 0.6; // cover
const XF = 0.3; // cross-fade
const only = process.argv[2];

const FORMATS = [
  { name: 'landscape', w: 1920, h: 1080, vw: 1280, vh: 720, file: 'preview_landscape_1920x1080.mp4', cover: 'cover_landscape_1920x1080.png' },
  { name: 'portrait', w: 1080, h: 1620, vw: 540, vh: 810, file: 'preview_portrait_1080x1620.mp4', cover: 'src/cover_portrait_1080x1620.png' },
];

/** Runs in the page before the game: time only moves when the recorder says so. */
function virtualClock() {
  let now = 0;
  let virtual = false;
  let seed = 12345;
  const cbs = [];
  const timers = [];
  const raf = window.requestAnimationFrame.bind(window);
  const st = window.setTimeout.bind(window);
  Math.random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  window.requestAnimationFrame = (f) => (virtual ? cbs.push(f) : raf((t) => (virtual ? cbs.push(f) : f((now = t)))));
  window.setTimeout = (f, ms = 0, ...a) => (virtual ? timers.push({ at: now + ms, f }) : st(f, ms, ...a));
  window.__clock = {
    start: () => (virtual = true),
    tick: (ms) => {
      now += ms;
      for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= now) timers.splice(i, 1)[0].f();
      for (const f of cbs.splice(0)) f(now);
    },
  };
}

async function record(fmt) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: fmt.vw, height: fmt.vh }, deviceScaleFactor: fmt.w / fmt.vw, hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { throw e; });
  await page.addInitScript(virtualClock);
  // a returning player: a first visit skips the title (no #build) and starts on level 1
  await page.addInitScript(`try { if (!localStorage.getItem('marbleworks_save_v1')) localStorage.setItem('marbleworks_save_v1', JSON.stringify({ v: 2, rev: 0, stats: { runs: 1 }, stars: { 1: 3 } })); } catch {}`);
  await page.route(/^https?:/, (r) => r.abort());
  await page.goto(pathToFileURL(resolve('dist/index.html')).href + '?e2e&lang=en');
  await page.waitForSelector('#build');
  await page.waitForFunction(() => !document.querySelector('#boot'));
  await page.addStyleTag({ content: '* { transition: none !important; cursor: none !important; } #tip { display: none !important; }' });
  await page.evaluate(() => __clock.start());
  await page.waitForTimeout(150);
  let ff;
  let frames = 0;
  const lens = [];
  const begin = (name) => {
    frames = 0;
    ff = spawn(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '8', '-pix_fmt', 'yuv444p', `${TMP}/${fmt.name}-${name}.mkv`], { stdio: ['pipe', 'inherit', 'inherit'] });
  };
  const end = () => new Promise((res) => {
    lens.push(frames / FPS);
    ff.on('exit', res);
    ff.stdin.end();
  });
  const tick = () => page.evaluate((ms) => __clock.tick(ms), 1000 / FPS);
  const frame = async (n = 1, each) => {
    for (let i = 0; i < n; i++) {
      await each?.(i);
      await tick();
      const shot = await page.screenshot({ type: 'jpeg', quality: 97, scale: 'device', caret: 'initial' });
      if (!ff.stdin.write(shot)) await new Promise((r) => ff.stdin.once('drain', r));
      frames++;
    }
  };
  const press = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
  const go = (id) => page.evaluate((n) => { __mw.go(n); document.querySelector('#np-ok')?.click(); }, id);
  const solved = async (id) => {
    await go(id);
    await page.evaluate(() => __mw.solve());
    await tick();
    await press('#pour');
  };
  const adv = (n) => page.evaluate((k) => __mw.advance(k), n);

  // 1. a four-colour machine in full flow
  await solved(36);
  await adv(330);
  await tick();
  begin('a');
  await frame(3.1 * FPS);
  await end();

  // 2. building it by hand
  await go(27);
  await tick();
  begin('b');
  await frame(7);
  const sol = await page.evaluate(() => [...__mw.state().sol].sort((a, b) => a[2] - b[2]));
  for (const [t, c, x, y, r] of sol) {
    const key = t === 'gate' ? 'gate' + c : t;
    const p = await page.evaluate(([k, wx, wy]) => {
      const b = document.querySelector(`[data-part=${k}]`).getBoundingClientRect();
      const [sx, sy] = __mw.toScreen(wx * 24, wy * 24);
      return [b.x + b.width / 2, b.y + b.height / 2, sx, sy];
    }, [key, x, y]);
    const fire = (type, k) => {
      const e = k * k * (3 - 2 * k);
      return page.evaluate(([type, key, cx, cy]) => {
        const target = type === 'pointerdown' ? document.querySelector(`[data-part=${key}]`) : window;
        target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', clientX: cx, clientY: cy }));
      }, [type, key, p[0] + (p[2] - p[0]) * e, p[1] + (p[3] - p[1]) * e - Math.sin(e * Math.PI) * 30]);
    };
    await fire('pointerdown', 0);
    await frame(14, (i) => fire('pointermove', (i + 1) / 14));
    await fire('pointerup', 1);
    await frame(5);
    const turns = await page.evaluate(([px, py, want]) => {
      const q = __mw.state().parts.find((o) => o.x === px && o.y === py);
      return q ? ((want - q.r + 36) % 24) - 12 : 0;
    }, [x, y, r]);
    for (let i = 0; i < Math.abs(turns); i++) {
      await press(turns > 0 ? '#rot-cw' : '#rot-ccw');
      await frame(3);
    }
    await frame(3);
  }
  const built = await page.evaluate(() => [__mw.state().parts.length, __mw.state().sol.length]);
  await frame(5);
  await press('#pour');
  await frame(26);
  await end();

  // 3. one gate is off: marbles spill, a tinker saves the pour
  await go(34);
  await page.evaluate(() => {
    __mw.solve();
    window.__bad = 1; // two notches off: a third of the pour misses, and two tinkers fix it
    __mw.setParts(__mw.state().parts.map((q, k) => (k === 1 ? { ...q, r: (q.r + 2) % 24 } : q)));
  });
  await tick();
  await press('#pour');
  await adv(185);
  await tick();
  begin('c');
  await frame(36);
  await press('#tinker');
  await frame(9);
  await page.evaluate(() => {
    const q = __mw.state().parts[window.__bad];
    const [x, y] = __mw.toScreen(q.x * 24, q.y * 24);
    document.querySelector('#game').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 3, pointerType: 'mouse', clientX: x, clientY: y }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 3, pointerType: 'mouse', clientX: x, clientY: y }));
  });
  await frame(8);
  for (let i = 0; i < 2; i++) {
    if (await page.evaluate(() => !!document.querySelector('#rot-ccw') && __mw.state().tinkers > 0 && __mw.state().tinkerMode)) await press('#rot-ccw');
    await frame(8);
  }
  if (await page.evaluate(() => __mw.state().tinkerMode)) await press('#tinker');
  let saved = -1;
  for (let i = 0; i < 4.5 * FPS && (saved < 0 || i - saved < 34); i++) {
    await frame();
    if (saved < 0 && (await page.evaluate(() => __mw.state().saves))) saved = i;
  }
  await end();

  // 4. five colours, perfect
  await solved(73);
  await page.evaluate(() => {
    for (let i = 0; i < 4000 && __mw.state().total - __mw.state().sorted > 14; i++) __mw.advance(1);
  });
  await tick();
  begin('d');
  let over = -1;
  for (let i = 0; i < 6 * FPS && (over < 0 || i - over < 3.2 * FPS); i++) {
    await frame();
    if (over < 0 && (await page.evaluate(() => __mw.state().over))) over = i;
  }
  await end();
  const last = await page.evaluate(() => __mw.state().stars);
  await browser.close();
  console.log(fmt.name, 'segments', lens.map((n) => n.toFixed(1)).join(' + '), 'built', built.join('/'), 'saved', saved >= 0, 'stars', last);
  if (saved < 0 || last !== 3 || built[0] !== built[1]) throw new Error('a scene did not play out as scripted');
  return lens;
}

function encode(fmt, lens) {
  const n = ['a', 'b', 'c', 'd'];
  const all = [HOLD + XF, ...lens];
  const parts = all.map((_, i) => `[${i}:v]scale=out_range=tv:out_color_matrix=bt709:flags=accurate_rnd,format=yuv420p,fps=${FPS},settb=AVTB,setsar=1[s${i}]`);
  let prev = 's0';
  let at = all[0];
  for (let i = 1; i < all.length; i++) {
    parts.push(`[${prev}][s${i}]xfade=transition=fade:duration=${XF}:offset=${(at - XF).toFixed(3)}[x${i}]`);
    prev = 'x' + i;
    at += all[i] - XF;
  }
  const out = `${OUT}/${fmt.file}`;
  const r = spawnSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-loop', '1', '-framerate', String(FPS), '-t', String(all[0]), '-i', `${OUT}/${fmt.cover}`,
    ...n.flatMap((s) => ['-i', `${TMP}/${fmt.name}-${s}.mkv`]), '-filter_complex', parts.join(';'), '-map', `[${prev}]`, '-t', '19.8',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-an', '-movflags', '+faststart', out], { stdio: 'inherit' });
  if (r.status) throw new Error('ffmpeg failed');
  // self-check against the portal rules
  const info = spawnSync(FF, ['-hide_banner', '-i', out], { encoding: 'utf8' }).stderr;
  const [, m, s] = /Duration: \d+:(\d+):([\d.]+)/.exec(info);
  const sec = Number(m) * 60 + Number(s);
  const ssim = spawnSync(FF, ['-hide_banner', '-i', out, '-i', `${OUT}/${fmt.cover}`, '-filter_complex', '[0:v]trim=end_frame=1,format=yuv420p[a];[1:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[b];[a][b]ssim', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const same = Number(/All:([\d.]+)/.exec(ssim)?.[1] ?? 0);
  const mb = statSync(out).size / 1048576;
  const ok = sec >= 15 && sec <= 20 && info.includes(`${fmt.w}x${fmt.h}`) && /h264.*yuv420p/.test(info) && !info.includes('Audio:') && mb < 50 && same > 0.98;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${out} ${sec.toFixed(2)}s ${mb.toFixed(1)}MB first frame vs cover ${same}`);
  if (!ok) process.exitCode = 1;
}

mkdirSync(TMP, { recursive: true });
for (const f of FORMATS) if (!only || only === f.name) encode(f, await record(f));
rmSync(TMP, { recursive: true });
