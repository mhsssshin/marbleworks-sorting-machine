import { Rng } from '../core/rng';

export type Ctx = CanvasRenderingContext2D;

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext('2d')!];
}

/** Marble palette: base, light, dark. Lightness steps keep the colours apart at thumbnail size. */
export const MARBLE: { base: string; light: string; dark: string; ink: string }[] = [
  { base: '#ef4444', light: '#ff9a86', dark: '#a3161f', ink: '#ffe9e2' },
  { base: '#3b82f6', light: '#93c8ff', dark: '#1a419f', ink: '#e6f2ff' },
  { base: '#facc15', light: '#fff3a0', dark: '#c27f05', ink: '#7a4a00' },
  { base: '#22c55e', light: '#a2f5b4', dark: '#0f7339', ink: '#06431f' },
  { base: '#a855f7', light: '#dfb8ff', dark: '#5f1fa5', ink: '#f7ecff' },
];
export const INK = '#2c1a0e';
export const BRASS = ['#fff0b8', '#e9bf5c', '#b9822b', '#7a4d14'];
export const TEAL = '#14b8a6';

export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

export function vgrad(c: Ctx, y0: number, y1: number, stops: string[]): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

/** Smooth tileable value noise. */
function noise(seed: number, px: number, py: number): (x: number, y: number) => number {
  const rng = new Rng(seed);
  const t = Float32Array.from({ length: px * py }, () => rng.next());
  const at = (x: number, y: number): number => t[(((y % py) + py) % py) * px + (((x % px) + px) % px)];
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = (x - xi) ** 2 * (3 - 2 * (x - xi));
    const v = (y - yi) ** 2 * (3 - 2 * (y - yi));
    const a = at(xi, yi) * (1 - u) + at(xi + 1, yi) * u;
    const b = at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u;
    return a * (1 - v) + b * v;
  };
}

type Rgb = [number, number, number];

/** One 256 x 256 wood grain tile: stretched noise, growth rings and fine pores. Tiles seamlessly. */
export function woodTile(seed: number, dark: Rgb, light: Rgb, contrast = 1): HTMLCanvasElement {
  const S = 256;
  const [c, x] = canvas(S, S);
  const img = x.createImageData(S, S);
  const warp = noise(seed, 4, 4);
  const bands = noise(seed + 1, 4, 16);
  const pore = noise(seed + 2, 16, 64);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const u = i / S;
      const v = j / S;
      const w = warp(u * 4, v * 4);
      const ring = 0.5 + 0.5 * Math.sin((v * 7 + w * 2.6) * Math.PI * 2);
      const band = bands(u * 4, v * 16);
      const fine = pore(u * 16, v * 64);
      const k = Math.min(1, Math.max(0, 0.5 + contrast * ((ring - 0.5) * 0.42 + (band - 0.5) * 0.45 + (fine - 0.5) * 0.5)));
      const o = (j * S + i) * 4;
      for (let n = 0; n < 3; n++) img.data[o + n] = dark[n] + (light[n] - dark[n]) * k;
      img.data[o + 3] = 255;
    }
  x.putImageData(img, 0, 0);
  return c;
}

let walnut: HTMLCanvasElement | null = null;
let maple: HTMLCanvasElement | null = null;
let oak: HTMLCanvasElement | null = null;
export const walnutTile = (): HTMLCanvasElement => (walnut ??= woodTile(11, [86, 54, 32], [142, 95, 58]));
export const mapleTile = (): HTMLCanvasElement => (maple ??= woodTile(23, [236, 211, 168], [253, 243, 220], 0.75));
export const oakTile = (): HTMLCanvasElement => (oak ??= woodTile(37, [166, 106, 56], [218, 160, 98]));

export function fillPattern(c: Ctx, tile: HTMLCanvasElement, scale: number, ox = 0, oy = 0): void {
  const p = c.createPattern(tile, 'repeat')!;
  p.setTransform(new DOMMatrix([scale, 0, 0, scale, ox, oy]));
  c.fillStyle = p;
}

/** The sunlit walnut workbench behind everything. */
export function paintBench(w: number, h: number, dpr: number): HTMLCanvasElement {
  const [c, x] = canvas(w, h);
  const plank = 150 * dpr;
  const rng = new Rng(5);
  for (let y = 0, i = 0; y < h; y += plank, i++) {
    fillPattern(x, walnutTile(), 1.9 * dpr, rng.range(0, 400), rng.range(0, 400));
    x.fillRect(0, y, w, plank);
    x.fillStyle = `rgba(${i % 2 ? '255,214,150' : '40,18,4'},${0.05 + rng.next() * 0.06})`;
    x.fillRect(0, y, w, plank);
    // crisp grain strokes over the soft tile
    for (let g = 0; g < 70; g++) {
      const gy = y + rng.next() * plank;
      const gx = rng.range(-0.2, 1) * w;
      const len = rng.range(60, 420) * dpr;
      const bow = rng.range(-5, 5) * dpr;
      x.strokeStyle = rng.next() < 0.7 ? `rgba(38,17,4,${rng.range(0.08, 0.3)})` : `rgba(255,215,160,${rng.range(0.05, 0.16)})`;
      x.lineWidth = rng.range(0.6, 1.8) * dpr;
      x.beginPath();
      x.moveTo(gx, gy);
      x.quadraticCurveTo(gx + len / 2, gy + bow, gx + len, gy);
      x.stroke();
    }
    x.fillStyle = 'rgba(30,14,4,.55)';
    x.fillRect(0, y - 1.5 * dpr, w, 2.5 * dpr);
    x.fillStyle = 'rgba(255,220,170,.22)';
    x.fillRect(0, y + 1 * dpr, w, 1.2 * dpr);
    const joint = rng.range(0.15, 0.85) * w;
    x.fillStyle = 'rgba(30,14,4,.45)';
    x.fillRect(joint, y, 2 * dpr, plank);
    for (const s of [-12, 14]) {
      x.beginPath();
      x.arc(joint + s * dpr, y + plank * 0.5, 3.4 * dpr, 0, 7);
      x.fillStyle = 'rgba(35,17,6,.6)';
      x.fill();
    }
  }
  // wood shavings and sawdust
  for (let i = 0; i < 26; i++) {
    const px = rng.next() * w;
    const py = rng.next() * h;
    const r = rng.range(5, 13) * dpr;
    const a = rng.range(0, 6.28);
    x.lineCap = 'round';
    for (const [col, off, lw] of [['rgba(35,16,5,.35)', 2.5, 4], ['#e8c48b', 0, 3.6], ['#fbe6bd', -0.8, 1.2]] as const) {
      x.strokeStyle = col;
      x.lineWidth = lw * dpr;
      x.beginPath();
      x.arc(px + off * dpr, py + off * dpr, r, a, a + 3.6);
      x.stroke();
    }
  }
  x.fillStyle = 'rgba(250,222,170,.35)';
  for (let i = 0; i < 220; i++) x.fillRect(rng.next() * w, rng.next() * h, dpr * rng.range(0.8, 2.2), dpr * rng.range(0.8, 1.6));

  // window light: painted tiny, scaled up, so the edges are soft
  const [l, lx] = canvas(64, 64);
  lx.fillStyle = 'rgba(255,226,160,1)';
  for (let a = 0; a < 2; a++)
    for (let b = 0; b < 3; b++) {
      const ox = -14 + a * 17 + b * 15;
      const oy = -4 + b * 20;
      lx.beginPath();
      lx.moveTo(ox, oy);
      lx.lineTo(ox + 14, oy);
      lx.lineTo(ox + 27, oy + 17);
      lx.lineTo(ox + 13, oy + 17);
      lx.fill();
    }
  x.save();
  x.globalCompositeOperation = 'soft-light';
  x.globalAlpha = 0.9;
  x.imageSmoothingQuality = 'high';
  x.drawImage(l, 0, 0, w, h);
  x.restore();
  const sun = x.createRadialGradient(w * 0.16, -h * 0.1, 0, w * 0.16, -h * 0.1, Math.hypot(w, h));
  sun.addColorStop(0, 'rgba(255,232,170,.62)');
  sun.addColorStop(0.4, 'rgba(255,205,125,.16)');
  sun.addColorStop(0.72, 'rgba(60,25,5,.12)');
  sun.addColorStop(1, 'rgba(30,10,0,.5)');
  x.fillStyle = sun;
  x.fillRect(0, 0, w, h);
  return c;
}

/** Brass gear, pre-rendered once and rotated when drawn. */
export function paintGear(r: number, teeth: number): HTMLCanvasElement {
  const pad = 6;
  const [c, x] = canvas((r + pad) * 2, (r + pad) * 2);
  x.translate(r + pad, r + pad);
  const inner = r * 0.84;
  x.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const s = (Math.PI * 2) / teeth;
    x.arc(0, 0, inner, a, a + s * 0.42);
    x.lineTo(Math.cos(a + s * 0.52) * r, Math.sin(a + s * 0.52) * r);
    x.arc(0, 0, r, a + s * 0.52, a + s * 0.88);
    x.lineTo(Math.cos(a + s) * inner, Math.sin(a + s) * inner);
  }
  x.closePath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const R = r * 0.5;
    x.moveTo(Math.cos(a) * R + r * 0.16, Math.sin(a) * R);
    x.arc(Math.cos(a) * R, Math.sin(a) * R, r * 0.16, 0, Math.PI * 2, true);
  }
  const g = x.createLinearGradient(-r, -r, r, r);
  ['#ffe9a6', '#dba94a', '#a8721f', '#e2b455', '#8a5a18'].forEach((s, i) => g.addColorStop(i / 4, s));
  x.fillStyle = g;
  x.fill('evenodd');
  x.lineWidth = Math.max(2, r * 0.045);
  x.strokeStyle = INK;
  x.stroke();
  for (const [R, col, lw] of [[0.72, 'rgba(90,55,10,.45)', 0.03], [0.7, 'rgba(255,245,200,.6)', 0.02], [0.28, 'rgba(90,55,10,.5)', 0.03]] as const) {
    x.beginPath();
    x.arc(0, 0, r * R, 0, 7);
    x.strokeStyle = col;
    x.lineWidth = r * lw;
    x.stroke();
  }
  x.beginPath();
  x.arc(0, 0, r * 0.15, 0, 7);
  x.fillStyle = '#5b3a12';
  x.fill();
  x.stroke();
  return c;
}

/** Colour-blind marks: red circle, blue triangle, yellow square, green hexagon, purple star. */
export function markPath(c: Ctx, color: number, r: number): void {
  c.beginPath();
  if (color === 0) {
    c.arc(0, 0, r * 0.86, 0, 7);
    return;
  }
  const [n, inner, rot] = ([[0, 0, 0], [3, 1, -90], [4, 1, 45], [6, 1, 0], [5, 0.48, -90]] as const)[color];
  const k = color === 1 ? 1.18 : 1.05;
  const steps = inner === 1 ? n : n * 2;
  for (let i = 0; i < steps; i++) {
    const a = ((rot + (i * 360) / steps) * Math.PI) / 180;
    const R = r * k * (i % 2 && inner !== 1 ? inner : 1);
    if (i) c.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    else c.moveTo(Math.cos(a) * R, Math.sin(a) * R);
  }
  c.closePath();
}

export function drawMark(c: Ctx, color: number, r: number, fill: string): void {
  markPath(c, color, r);
  if (color === 0) {
    c.lineWidth = r * 0.5;
    c.strokeStyle = fill;
    c.stroke();
  } else {
    c.fillStyle = fill;
    c.fill();
  }
}

export interface MarbleSprite {
  body: HTMLCanvasElement;
  mark: HTMLCanvasElement;
  gloss: HTMLCanvasElement;
  shadow: HTMLCanvasElement;
  half: number;
}

/** Glass marble in layers: the mark spins with the roll, the highlight stays with the sun. */
export function paintMarble(color: number, r: number, boldMarks: boolean): MarbleSprite {
  const half = r * 1.35;
  const mk = (fn: (c: Ctx) => void): HTMLCanvasElement => {
    const [c, x] = canvas(half * 2, half * 2);
    x.translate(half, half);
    fn(x);
    return c;
  };
  const m = MARBLE[color];
  const body = mk((c) => {
    const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    g.addColorStop(0, m.light);
    g.addColorStop(0.45, m.base);
    g.addColorStop(1, m.dark);
    c.beginPath();
    c.arc(0, 0, r * 0.96, 0, 7);
    c.fillStyle = g;
    c.fill();
    // light gathered at the far side of the glass
    const b = c.createRadialGradient(r * 0.3, r * 0.5, 0, r * 0.3, r * 0.5, r * 0.62);
    b.addColorStop(0, m.light);
    b.addColorStop(1, 'rgba(255,255,255,0)');
    c.globalAlpha = 0.6;
    c.fillStyle = b;
    c.beginPath();
    c.arc(0, 0, r * 0.9, 0, 7);
    c.fill();
    c.globalAlpha = 1;
    c.beginPath();
    c.arc(0, 0, r * 0.96, 0, 7);
    c.lineWidth = Math.max(1, r * 0.15);
    c.strokeStyle = INK;
    c.stroke();
  });
  const mark = mk((c) => {
    c.globalAlpha = boldMarks ? 1 : 0.82;
    drawMark(c, color, r * (boldMarks ? 0.62 : 0.46), boldMarks ? (color === 2 || color === 3 ? '#20120a' : '#fff') : m.ink);
  });
  const gloss = mk((c) => {
    c.fillStyle = 'rgba(255,255,255,.95)';
    c.beginPath();
    c.ellipse(-r * 0.36, -r * 0.44, r * 0.26, r * 0.17, -0.7, 0, 7);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.4)';
    c.lineWidth = r * 0.12;
    c.beginPath();
    c.arc(0, 0, r * 0.74, 3.4, 4.1);
    c.stroke();
  });
  const shadow = mk((c) => {
    const g = c.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.2);
    g.addColorStop(0, 'rgba(70,35,8,.5)');
    g.addColorStop(1, 'rgba(70,35,8,0)');
    c.fillStyle = g;
    c.fillRect(-half, -half, half * 2, half * 2);
  });
  return { body, mark, gloss, shadow, half };
}

export function rivet(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  c.arc(x + r * 0.25, y + r * 0.35, r * 1.12, 0, 7);
  c.fillStyle = 'rgba(60,32,5,.55)';
  c.fill();
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r);
  g.addColorStop(0, '#fff6cf');
  g.addColorStop(0.5, '#dca84a');
  g.addColorStop(1, '#8a5a18');
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = g;
  c.fill();
}
