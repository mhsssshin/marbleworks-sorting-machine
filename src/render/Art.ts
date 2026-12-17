import benchUrl from '../assets/bench.webp';
import bowlUrl from '../assets/bowl.webp';
import cabinetUrl from '../assets/cabinet.webp';
import matsUrl from '../assets/mats.webp';
import mugUrl from '../assets/mug.webp';
import partsUrl from '../assets/parts.webp';
import planUrl from '../assets/plan.webp';
import planesUrl from '../assets/planes.webp';
import toolsUrl from '../assets/tools.webp';
import { ATLAS, LIT, SHEET, SpriteName } from './atlas';
import { canvas, Ctx } from './textures';

/**
 * Baked 3D art (npm run art). Parts are stored unlit: colour, surface direction, occlusion and material.
 * lit() lights them here for the exact size and angle they are drawn at, so the sun stays in the top left corner
 * however a part is turned. Results are cached.
 */
type Picture = keyof typeof LIT;
const pics = {} as Record<Picture | 'parts' | 'planes' | 'mats', HTMLImageElement>;

export async function loadArt(): Promise<void> {
  const urls = {
    bench: benchUrl, bowl: bowlUrl, cabinet: cabinetUrl, mug: mugUrl, plan: planUrl, tools: toolsUrl,
    parts: partsUrl, planes: planesUrl, mats: matsUrl,
  };
  await Promise.all(
    (Object.keys(urls) as (keyof typeof urls)[]).map(async (n) => {
      const i = new Image();
      i.src = urls[n];
      await i.decode();
      pics[n] = i;
    }),
  );
}

export const picture = (n: Picture): HTMLImageElement => pics[n];

/** Draws a fully lit picture so that its world rectangle lands around (0, 0). */
export function drawPicture(c: Ctx, n: Picture): void {
  const [x, y, w, h] = LIT[n];
  c.drawImage(pics[n], x, y, w, h);
}

// ---- light -----------------------------------------------------------------------------------------------------------
// The same studio as scripts/art/glsl.mjs, tabulated over the surface direction.
const N = 128;
const ROUGH = 8;
interface Light { dif: Float32Array; hemi: Float32Array; env: Float32Array; spec: Float32Array[]; fres: Float32Array }
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

function studio(front: boolean): Light {
  const L = front ? [0, 0, 1] : [-0.4587, -0.6581, 0.5983];
  const hl = Math.hypot(L[0], L[1], L[2] + 1);
  const H = [L[0] / hl, L[1] / hl, (L[2] + 1) / hl];
  const o: Light = {
    dif: new Float32Array(N * N), hemi: new Float32Array(N * N * 3), env: new Float32Array(N * N * 3),
    spec: Array.from({ length: ROUGH }, () => new Float32Array(N * N)), fres: new Float32Array(N * N),
  };
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      let x = (i / (N - 1)) * 2 - 1;
      let y = (j / (N - 1)) * 2 - 1;
      const l = Math.hypot(x, y);
      if (l > 1) {
        x /= l;
        y /= l;
      }
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      o.dif[k] = Math.max(0, x * L[0] + y * L[1] + z * L[2]) * (front ? 0.42 : 1);
      const up = front ? 0.62 : -y * 0.5 + 0.5;
      const r = [2 * z * x, 2 * z * y, 2 * z * z - 1];
      // a turning wheel gets rings of light instead of a window, they look right at every angle
      const ru = front ? 0.40 + 0.2 * Math.cos(l * 7) : -r[1] * 0.5 + 0.5;
      const win = front ? 0 : smooth(0.34, 0.22, Math.abs(r[0] + 0.46)) * smooth(0.3, 0.18, Math.abs(r[1] + 0.56)) * (r[2] > 0 ? 1 : 0);
      const lamp = front ? 0 : smooth(0.45, 0.95, (r[0] * 0.7 + r[1] * 0.55 + r[2] * 0.25) / 0.925);
      const e = smooth(0.18, 0.9, ru);
      for (let n = 0; n < 3; n++) {
        o.hemi[k * 3 + n] = mix([0.22, 0.15, 0.12][n], [0.46, 0.45, 0.46][n], up) * (0.35 + 0.65 * z);
        o.env[k * 3 + n] = mix([0.055, 0.028, 0.016][n], [0.56, 0.5, 0.43][n], e) + win * [2.6, 2.45, 2.15][n] + lamp * [0.85, 0.42, 0.16][n];
      }
      o.fres[k] = (1 - z) ** 4;
      const nh = Math.max(0, x * H[0] + y * H[1] + z * H[2]);
      for (let q = 0; q < ROUGH; q++) {
        const ro = q / (ROUGH - 1);
        o.spec[q][k] = nh ** mix(260, 14, ro) * mix(1.7, 0.1, ro) * (front ? 0.04 : 1);
      }
    }
  return o;
}
let side: Light | null = null;
let front: Light | null = null;

const toLin = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
const GS = 1024;
const toSrgb = Uint8ClampedArray.from({ length: GS * 3 }, (_, i) => {
  const c = i / GS;
  return 255 * ((c * (2.2 * c + 0.1)) / (c * (2 * c + 0.62) + 0.1)) ** (1 / 2.2);
});
export const linear = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => toLin[parseInt(hex.slice(i, i + 2), 16)]) as [number, number, number];

// ---- sprites ---------------------------------------------------------------------------------------------------------
export interface LitOptions {
  /** pixels per world unit */
  k: number;
  /** angle in radians */
  rot?: number;
  /** colour of the enamel, #rrggbb */
  tint?: string;
  /** stretch to this size around the origin, keeping `cut` units at the sides and at top and bottom */
  size?: [number, number];
  cut?: [number, number];
  /** light from the viewer, for things that keep turning */
  front?: boolean;
}
export interface LitSprite { img: HTMLCanvasElement; x: number; y: number; w: number; h: number }

const cache = new Map<string, LitSprite>();
export const clearLit = (): void => cache.clear();

const scratch: Ctx[] = [];
function pad(i: number, w: number, h: number): Ctx {
  let c = scratch[i];
  if (!c) {
    const el = document.createElement('canvas');
    scratch[i] = c = el.getContext('2d', { willReadFrequently: true })!;
  }
  if (c.canvas.width < w || c.canvas.height < h) {
    c.canvas.width = Math.max(w, c.canvas.width);
    c.canvas.height = Math.max(h, c.canvas.height);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, w, h);
  c.imageSmoothingQuality = 'high';
  return c;
}

/** One sprite, lit for this scale, angle and colour. The rectangle is in world units around the part's origin. */
export function lit(name: SpriteName, o: LitOptions): LitSprite {
  const key = [name, o.k.toFixed(3), o.rot?.toFixed(3), o.tint, o.size, o.front].join();
  const hit = cache.get(key);
  if (hit) return hit;
  const [sx, sy, sw, sh, bx, by, bw, bh] = ATLAS[name];
  const [aw, ah] = o.size ?? [bw, bh];
  const ax = o.size ? -aw / 2 : bx;
  const ay = o.size ? -ah / 2 : by;
  const rot = o.rot ?? 0;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  let x0 = ax;
  let y0 = ay;
  let x1 = ax + aw;
  let y1 = ay + ah;
  if (rot) {
    const xs = [ax, ax + aw, ax, ax + aw].map((x, i) => x * cos - [ay, ay, ay + ah, ay + ah][i] * sin);
    const ys = [ax, ax + aw, ax, ax + aw].map((x, i) => x * sin + [ay, ay, ay + ah, ay + ah][i] * cos);
    x0 = Math.min(...xs);
    x1 = Math.max(...xs);
    y0 = Math.min(...ys);
    y1 = Math.max(...ys);
  }
  const { k } = o;
  const W = Math.ceil((x1 - x0) * k) + 2;
  const H = Math.ceil((y1 - y0) * k) + 2;
  const q = sw / bw;
  const layer = (i: number, img: HTMLImageElement, off: number): Uint8ClampedArray => {
    const c = pad(i, W, H);
    c.setTransform(k * cos, k * sin, -k * sin, k * cos, 1 - x0 * k, 1 - y0 * k);
    if (o.size) {
      // nine slices: [from, length] in the sheet, then in the sprite
      const [ex, ey] = o.cut ?? [20, 20];
      const cut = (a: number, d: number, e: number): number[][] => [[0, e, 0, e], [e, a - 2 * e, e, d - 2 * e], [a - e, e, d - e, e]].filter((t) => t[1] > 0 && t[3] > 0);
      for (const [u, uw, x, w] of cut(bw, aw, ex))
        for (const [v, vh, y, h] of cut(bh, ah, ey)) c.drawImage(img, sx + u * q, sy + off + v * q, uw * q, vh * q, ax + x, ay + y, w + 0.3 / k, h + 0.3 / k);
    } else c.drawImage(img, sx, sy + off, sw, sh, ax, ay, aw, ah);
    return c.getImageData(0, 0, W, H).data;
  };
  const col = layer(0, pics.parts, 0);
  const mat = layer(1, pics.mats, 0);
  const nxs = layer(2, pics.planes, 0);
  const nys = layer(3, pics.planes, SHEET.h);
  const aos = layer(4, pics.planes, SHEET.h * 2);
  const L = o.front ? (front ??= studio(true)) : (side ??= studio(false));
  const tint = o.tint ? linear(o.tint) : [0.8, 0.8, 0.8];
  const [img, c] = canvas(W, H);
  const out = c.createImageData(W, H);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!col[i + 3]) continue;
    const nx = nxs[i] / 127.5 - 1;
    const ny = nys[i] / 127.5 - 1;
    const rx = nx * cos - ny * sin;
    const ry = nx * sin + ny * cos;
    const n = Math.max(0, Math.min(N - 1, ((ry * 0.5 + 0.5) * (N - 1) + 0.5) | 0)) * N + Math.max(0, Math.min(N - 1, ((rx * 0.5 + 0.5) * (N - 1) + 0.5) | 0));
    const ao = aos[i] / 255;
    const m = mat[i] / 255;
    const ro = mat[i + 1] / 255;
    const t = mat[i + 2] / 255;
    const dif = L.dif[n];
    const sp = L.spec[(ro * (ROUGH - 1) + 0.5) | 0][n];
    const f = (0.035 + 0.4 * L.fres[n]) * (1 - ro);
    for (let j = 0; j < 3; j++) {
      const lin = toLin[col[i + j]];
      const a = lin * (1 - t) + lin * t * tint[j] * 1.1;
      const e = L.env[n * 3 + j] * (1 - 0.45 * ro);
      const he = L.hemi[n * 3 + j];
      const sun = j === 0 ? 0.98 : j === 1 ? 0.87 : 0.71;
      const plain = a * (he * ao + sun * dif) + (e * f + sp) * (0.35 + 0.65 * ao);
      const metal = a * (e * (0.4 + 0.6 * ao) * 1.05 + sun * 0.43 * dif * dif + he * 0.1) + sp * 0.8;
      d[i + j] = toSrgb[Math.min(GS * 3 - 1, ((plain + (metal - plain) * m) * GS) | 0)];
    }
    d[i + 3] = col[i + 3];
  }
  c.putImageData(out, 0, 0);
  const s = { img, x: x0 - 1 / k, y: y0 - 1 / k, w: W / k, h: H / k };
  cache.set(key, s);
  return s;
}

export function drawLit(c: Ctx, name: SpriteName, o: LitOptions, x = 0, y = 0): void {
  const s = lit(name, o);
  c.drawImage(s.img, s.x + x, s.y + y, s.w, s.h);
}

/** Soft sun shadow plus a thin dark contact line, so a thing stands out from the bright panel. */
export function withShadow(src: HTMLCanvasElement, k: number, depth = 1): HTMLCanvasElement {
  const [cv, c] = canvas(src.width, src.height);
  c.shadowColor = 'rgba(52,24,6,.55)';
  c.shadowBlur = 7 * k * depth;
  c.shadowOffsetX = 5 * k * depth;
  c.shadowOffsetY = 8 * k * depth;
  c.drawImage(src, 0, 0);
  c.shadowColor = 'rgba(38,16,4,.9)';
  c.shadowBlur = 2.2 * k;
  c.shadowOffsetX = 0.4 * k;
  c.shadowOffsetY = 0.8 * k;
  c.drawImage(src, 0, 0);
  return cv;
}

/** Baked pictures for the stylesheet: --star, --coin, --wood. */
export function publishCss(): void {
  const set = (n: string, cv: HTMLCanvasElement, type = 'image/png'): void =>
    document.documentElement.style.setProperty(n, `url(${cv.toDataURL(type, 0.8)})`);
  set('--star', lit('star', { k: 1.6 }).img);
  set('--coin', lit('coin', { k: 1.4 }).img);
  set('--cog', lit('gearB', { k: 1, front: true }).img);
  const [w, c] = canvas(640, 400);
  c.drawImage(pics.bench, 0, 0, 1600, 1000, 0, 0, 640, 400);
  set('--wood', w, 'image/jpeg');
}
