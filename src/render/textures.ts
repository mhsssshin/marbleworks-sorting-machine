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
  const lin = (hex: string): number[] => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
  const [base, light, dark] = [lin(m.base), lin(m.light), lin(m.dark)];
  /** shades the sphere pixel by pixel: fn gets the surface direction, returns linear colour and alpha */
  const ball = (fn: (x: number, y: number, z: number) => number[]): HTMLCanvasElement => {
    const n = Math.max(1, Math.ceil(half * 2));
    const [cv, c] = canvas(n, n);
    const img = c.createImageData(n, n);
    const R = r * 0.98;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5 - half) / R;
        const y = (j + 0.5 - half) / R;
        const l = Math.hypot(x, y);
        const edge = Math.min(1, (1 - l) * R + 0.5);
        if (edge <= 0) continue;
        const k = Math.min(1, 0.999 / Math.max(l, 1e-6));
        const px = l > 0.999 ? x * k : x;
        const py = l > 0.999 ? y * k : y;
        const p = fn(px, py, Math.sqrt(Math.max(0, 1 - px * px - py * py)));
        const o = (j * n + i) * 4;
        for (let q = 0; q < 3; q++) img.data[o + q] = 255 * Math.min(1, p[q]) ** (1 / 2.2);
        img.data[o + 3] = 255 * edge * p[3];
      }
    c.putImageData(img, 0, 0);
    return cv;
  };
  const step = (a: number, b: number, v: number): number => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const body = ball((x, y, z) => {
    // coloured glass: dark towards the rim, light gathers opposite to the window
    const sun = Math.max(0, -0.46 * x - 0.66 * y + 0.6 * z);
    const glow = Math.exp(-((x - 0.3) ** 2 + (y - 0.46) ** 2) * 5.5);
    const rim = step(0.5, 0, z);
    const bounce = step(0.62, 0.98, Math.hypot(x, y)) * step(0.1, 0.9, x * 0.5 + y * 0.8);
    return [0, 1, 2].map((q) => (base[q] * (0.5 + 0.62 * sun) + light[q] * glow * 0.5) * (1 - rim * 0.72) + dark[q] * rim * 0.42 + light[q] * bounce * 0.4).concat(1);
  });
  const mark = mk((c) => {
    c.globalAlpha = boldMarks ? 1 : 0.85;
    drawMark(c, color, r * (boldMarks ? 0.62 : 0.46), boldMarks ? (color === 2 || color === 3 ? '#20120a' : '#fff') : m.ink);
  });
  const gloss = ball((x, y, z) => {
    // the window in the glass, with its cross bar, a soft sheen and a thin bright edge
    const u = x + 0.4;
    const v = y + 0.46;
    const a = u * 0.8 - v * 0.6;
    const b = u * 0.6 + v * 0.8;
    const s = Math.max(0.05, 1.2 / r);
    const win = step(0.23 + s, 0.23 - s, Math.abs(a)) * step(0.13 + s, 0.13 - s, Math.abs(b)) * (r > 22 ? 1 - 0.75 * step(0.035, 0.015, Math.abs(a)) : 1);
    const sheen = step(0.95, 0.1, Math.hypot(u, v)) * 0.09;
    const edge = step(0.4, 0.06, z) * step(0.1, 0.9, -x * 0.5 - y * 0.8) * 0.3;
    return [1, 1, 0.97, Math.min(0.96, win * 0.93 + sheen + edge)];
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
