// npm run art — renders the 3D models of glsl.mjs to src/assets/*.webp and src/render/atlas.ts (needs a GPU).
//   node scripts/art/bake.mjs name …   only writes previews of those models to release/art/<name>.png
// Parts go into one sheet as colour + planes (normal x, normal y, occlusion) + material (metal, rough, tint). The game
// lights them itself, so a turned part is still lit from the top left. Cabinet, bench and props are stored fully lit.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { LIT, PARTS, shader } from './glsl.mjs';

const SS = 4;
const only = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }).catch(() => chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const p = await b.newPage();
p.on('console', (m) => console.log(m.text()));
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.setContent('<body></body>');
await p.evaluate(() => {
  const TILE = 256;
  const c0 = document.createElement('canvas');
  c0.width = c0.height = TILE;
  const gl = c0.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  if (!gl) throw new Error('WebGL2 is needed to bake the art');
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const sh = (t, s) => {
    const o = gl.createShader(t);
    gl.shaderSource(o, s);
    gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
    return o;
  };
  /** averaged RGBA image (premultiplied, 0..255) of one pass */
  window.render = (src, rect, w, h, modes, ss) => {
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, src));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const l = gl.getAttribLocation(pr, 'a');
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    const u = (n) => gl.getUniformLocation(pr, n);
    gl.uniform4f(u('R'), ...rect);
    gl.uniform2f(u('res'), w, h);
    gl.viewport(0, 0, TILE, TILE);
    const px = new Uint8Array(TILE * TILE * 4);
    const res = modes.map((mode) => {
      gl.uniform1i(u('MODE'), mode);
      const out = new Float32Array(w * h * 4);
      for (let ty = 0; ty < h; ty += TILE)
        for (let tx = 0; tx < w; tx += TILE) {
          const tw = Math.min(TILE, w - tx);
          const th = Math.min(TILE, h - ty);
          gl.uniform2f(u('tile'), tx, ty);
          for (let s = 0; s < ss * ss; s++) {
            gl.uniform2f(u('jit'), ((s % ss) + 0.5) / ss - 0.5, (Math.floor(s / ss) + 0.5) / ss - 0.5);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.readPixels(0, 0, tw, th, gl.RGBA, gl.UNSIGNED_BYTE, px);
            for (let y = 0; y < th; y++)
              for (let x = 0; x < tw; x++) {
                const i = (y * tw + x) * 4;
                if (!px[i + 3]) continue;
                const o = ((h - 1 - ty - y) * w + tx + x) * 4;
                for (let k = 0; k < 4; k++) out[o + k] += px[i + k] / (ss * ss);
              }
          }
        }
      return out;
    });
    gl.deleteProgram(pr);
    return res;
  };
  window.store = {};
  window.unmul = (f, w, h) => {
    const d = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < d.length; i += 4) {
      const a = f[i + 3] / 255;
      if (a <= 0) continue;
      for (let k = 0; k < 3; k++) d[i + k] = f[i + k] / a;
      d[i + 3] = f[i + 3];
    }
    return new ImageData(d, w, h);
  };
  window.cv = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  window.enc = async (c, type, q) => {
    const bl = await new Promise((r) => c.toBlob(r, type, q));
    const a = new Uint8Array(await bl.arrayBuffer());
    let s = '';
    for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192));
    return btoa(s);
  };
});
mkdirSync('release/art', { recursive: true });
mkdirSync('src/assets', { recursive: true });
const save = (f, b64) => {
  const d = Buffer.from(b64, 'base64');
  writeFileSync(f, d);
  return `${(d.length / 1024).toFixed(0)} KB`;
};

for (const [name, [x, y, w, h, body, o]] of Object.entries(LIT)) {
  if (only.length && !only.includes(name)) continue;
  const t = Date.now();
  const W = Math.round(w * o.px);
  const H = Math.round(h * o.px);
  const r = await p.evaluate(
    async ([src, rect, W, H, ss, q]) => {
      const c = cv(W, H);
      c.getContext('2d').putImageData(unmul(render(src, rect, W, H, [3], ss)[0], W, H), 0, 0);
      return { png: await enc(c, 'image/png'), webp: await enc(c, 'image/webp', q) };
    },
    [shader(body, o), [x, y, w, h], W, H, o.ss, o.q / 100],
  );
  save(`release/art/${name}.png`, r.png);
  console.log(`${name} ${W}x${H} ${save(only.length ? `release/art/${name}.webp` : `src/assets/${name}.webp`, r.webp)} ${Date.now() - t} ms`);
}

const names = Object.keys(PARTS).filter((n) => !only.length || only.includes(n));
if (names.length) {
  // shelf packing, tallest first
  const SW = 1200;
  const at = {};
  let X = 0;
  let Y = 0;
  let row = 0;
  for (const n of [...names].sort((i, j) => PARTS[j][3] - PARTS[i][3])) {
    const k = /^(gear|bin|star)/.test(n) ? 2 : 3;
    const w = PARTS[n][2] * k;
    const h = PARTS[n][3] * k;
    if (X + w > SW) {
      X = 0;
      Y += row + 2;
      row = 0;
    }
    at[n] = [X, Y, w, h];
    X += w + 2;
    row = Math.max(row, h);
  }
  const SH = Math.ceil((Y + row) / 2) * 2;
  for (const n of names) {
    const t = Date.now();
    const [x, y, w, h, body] = PARTS[n];
    const [, , W, H] = at[n];
    const png = await p.evaluate(
      async ([n, src, rect, W, H, ss]) => {
        store[n] = render(src, rect, W, H, [0, 1, 2, 3], ss);
        const c = cv(W, H);
        c.getContext('2d').putImageData(unmul(store[n][3], W, H), 0, 0);
        return enc(c, 'image/png');
      },
      [n, shader(body, { ao: n.startsWith('gear') ? 6 : 4 }), [x, y, w, h], W, H, SS],
    );
    save(`release/art/${n}.png`, png);
    console.log(`${n} ${W}x${H} ${Date.now() - t} ms`);
  }
  if (!only.length) {
    const r = await p.evaluate(
      async ([at, SW, SH]) => {
        const col = cv(SW, SH);
        const g = col.getContext('2d');
        const mat = cv(SW, SH);
        const mg = mat.getContext('2d');
        // three grey planes below each other: full luma resolution, where a colour picture would halve it
        const pl = new ImageData(SW, SH * 3);
        for (let i = 0; i < pl.data.length; i += 4) {
          pl.data[i] = pl.data[i + 1] = pl.data[i + 2] = 128;
          pl.data[i + 3] = 255;
        }
        for (const [n, [X, Y, W, H]] of Object.entries(at)) {
          g.putImageData(unmul(store[n][0], W, H), X, Y);
          mg.putImageData(unmul(store[n][2], W, H), X, Y);
          const f = store[n][1];
          for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++) {
              const i = (y * W + x) * 4;
              const a = f[i + 3] / 255;
              if (a <= 0) continue;
              for (let k = 0; k < 3; k++) {
                const o = ((Y + y + SH * k) * SW + X + x) * 4;
                pl.data[o] = pl.data[o + 1] = pl.data[o + 2] = f[i + k] / a;
              }
            }
        }
        const pc = cv(SW, SH * 3);
        pc.getContext('2d').putImageData(pl, 0, 0);
        return { col: await enc(col, 'image/webp', 0.88), pl: await enc(pc, 'image/webp', 0.88), ma: await enc(mat, 'image/webp', 0.85) };
      },
      [at, SW, SH],
    );
    console.log(`sheet ${SW}x${SH}: colour ${save('src/assets/parts.webp', r.col)}, planes ${save('src/assets/planes.webp', r.pl)}, material ${save('src/assets/mats.webp', r.ma)}`);
    const line = (n, v) => `  ${n}: [${v.join(', ')}],`;
    writeFileSync(
      'src/render/atlas.ts',
      `// generated by scripts/art/bake.mjs, do not edit
export const SHEET = { w: ${SW}, h: ${SH} };
/** place in the sheet (px), then the rectangle it covers in world units around the part's origin */
export const ATLAS = {
${names.map((n) => line(n, [...at[n], ...PARTS[n].slice(0, 4)])).join('\n')}
} as const;
export type SpriteName = keyof typeof ATLAS;
/** world rectangles of the fully lit pictures */
export const LIT = {
${Object.keys(LIT).map((n) => line(n, LIT[n].slice(0, 4))).join('\n')}
} as const;
`,
    );
  }
}
await b.close();
