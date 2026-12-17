import { FAN_HALF, FAN_REACH, MAGNET_R } from '../game/Parts';
import { PartType } from '../game/types';
import { drawLit } from './Art';
import { canvas, Ctx, drawMark, INK, MARBLE, rr } from './textures';

function path(c: Ctx, pts: [number, number][], close = false): void {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
  if (close) c.closePath();
}

/** Glass between two mirrored sides: a faint tint, a window reflection and a bright edge. */
export function glass(c: Ctx, right: [number, number][]): void {
  const left = right.map(([x, y]) => [-x, y] as [number, number]).reverse();
  const x = right[0][0];
  path(c, [...right, ...left], true);
  const g = c.createLinearGradient(-x, 0, x, 0);
  g.addColorStop(0, 'rgba(225,250,255,.5)');
  g.addColorStop(0.22, 'rgba(190,235,245,.14)');
  g.addColorStop(0.7, 'rgba(165,220,235,.10)');
  g.addColorStop(1, 'rgba(140,205,225,.34)');
  c.fillStyle = g;
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = 'rgba(255,255,255,.34)';
  const [, y0] = right[0];
  for (const [a, w] of [[-x * 0.62, x * 0.2], [-x * 0.32, x * 0.07]]) {
    path(c, [[a, y0], [a + w, y0], [a + w + 24, y0 + 48], [a + 24, y0 + 48]], true);
    c.fill();
  }
  c.restore();
}

/** Static art of a part around the origin. `c` is scaled by k but not turned: the light must know the angle. */
export function drawPart(c: Ctx, t: PartType, color: number, k: number, rot: number): void {
  const o = { k, rot, tint: t === 'gate' ? MARBLE[color].base : undefined };
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (t === 'funnel') {
    c.save();
    c.rotate(rot);
    glass(c, [[34, -30], [15, 8], [15, 30]]);
    c.restore();
  }
  drawLit(c, t, o);
  c.rotate(rot);
  if (t === 'gate') {
    const m = MARBLE[color];
    drawMark(c, color, 5.4, color === 2 || color === 3 ? m.ink : '#fff');
  } else if (t === 'reverse') {
    c.strokeStyle = '#5b2a86';
    c.lineWidth = 2.3;
    for (const s of [1, -1]) {
      path(c, [[-5 * s, -2.8 * s], [5 * s, -2.8 * s], [2 * s, -5.6 * s]]);
      c.stroke();
    }
  }
  c.restore();
}

export interface LiveState {
  time: number;
  /** machine is switched on */
  on: boolean;
  /** splitter/prism: which side is next (-1 left, 1 right) */
  side: number;
  /** 0..1, decays after a hit */
  kick: number;
  /** show reach of magnets and fans */
  field: boolean;
}

const chips = new Map<string, HTMLCanvasElement>();
/** Two-coloured dot that shows what a prism puts out. */
function chipArt(a: string, b: string): HTMLCanvasElement {
  let cv = chips.get(a + b);
  if (!cv) {
    const [el, c] = canvas(64, 64);
    c.scale(4, 4);
    c.translate(8, 8);
    const half = (r: number, from: number, to: number, fill: string): void => {
      c.beginPath();
      c.arc(0, 0, r, from, to);
      c.fillStyle = fill;
      c.fill();
    };
    half(6.8, 0, 7, INK);
    half(5.3, Math.PI * 0.5, Math.PI * 1.5, a);
    half(5.3, -Math.PI * 0.5, Math.PI * 0.5, b);
    c.beginPath();
    c.ellipse(-1.6, -2, 2, 1.2, -0.6, 0, 7);
    c.fillStyle = 'rgba(255,255,255,.8)';
    c.fill();
    chips.set(a + b, (cv = el));
  }
  return cv;
}

/** Animated details, drawn every frame on top of the cached sprite (already rotated). */
export function drawLive(c: Ctx, t: PartType, s: LiveState, k: number): void {
  const time = s.on ? s.time : 0;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (t === 'splitter') {
    const d = s.side;
    c.save();
    c.translate(0, -19);
    c.fillStyle = 'rgba(30,12,2,.35)';
    c.save();
    c.translate(2, 3);
    c.rotate(d * -0.55);
    rr(c, -4, -18, 8, 23, 4);
    c.fill();
    c.restore();
    drawLit(c, 'flap', { k, rot: d * -0.55 });
    c.restore();
    for (const [col, lw] of [['rgba(30,12,2,.7)', 5], ['#ffd873', 2.6]] as const) {
      c.strokeStyle = col;
      c.lineWidth = lw;
      path(c, [[-6 * d, 12], [6 * d, 12], [2 * d, 8]]);
      c.stroke();
      path(c, [[6 * d, 12], [2 * d, 16]]);
      c.stroke();
    }
  } else if (t === 'prism') {
    const chip = (x: number, a: string, b: string): void => c.drawImage(chipArt(a, b), x - 8, 11, 16, 16);
    // purple gives red + blue, green gives yellow + blue
    chip(16 * s.side, MARBLE[0].base, MARBLE[2].base);
    chip(-16 * s.side, MARBLE[1].base, MARBLE[1].base);
  } else if (t === 'belt') {
    const off = (time * 60) % 18;
    // the arrows fade at the ends of the window; no clip needed
    for (const [col, lw] of [['rgba(255,160,40,.35)', 4.5], ['#ffc04a', 2]] as const) {
      c.strokeStyle = col;
      c.lineWidth = lw;
      for (let x = -56 + off; x < 50; x += 18) {
        const a = Math.min(1, (39 - Math.abs(x)) / 8);
        if (a <= 0) continue;
        c.globalAlpha = a;
        path(c, [[x - 2.5, -2.6], [x + 1, 0], [x - 2.5, 2.6]]);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(255,240,215,.45)';
    c.lineWidth = 1.8;
    for (let x = -50 + off; x < 50; x += 18) {
      path(c, [[x, -10], [x + 5, -10]]);
      c.stroke();
      path(c, [[-x, 10], [-x - 5, 10]]);
      c.stroke();
    }
  } else if (t === 'fan') {
    if (s.field || s.on) {
      c.strokeStyle = 'rgba(255,255,255,.85)';
      for (let i = 0; i < 7; i++) {
        const p = (((s.time * 1.1 + i * 0.37) % 1) + 1) % 1;
        const x = -FAN_HALF + 5 + ((i * 17) % (FAN_HALF * 2 - 8));
        c.globalAlpha = Math.sin(p * Math.PI) * (s.on ? 0.75 : 0.4);
        c.lineWidth = 2.2;
        path(c, [[x, -30 - p * (FAN_REACH - 40)], [x, -44 - p * (FAN_REACH - 40)]]);
        c.stroke();
      }
      c.globalAlpha = 1;
    }
    c.save();
    if (s.on) {
      c.beginPath();
      c.arc(0, 0, 16, 0, 7);
      c.fillStyle = 'rgba(255,248,230,.2)';
      c.fill();
    }
    c.rotate(time * 16);
    drawLit(c, 'blades', { k, front: true });
    c.restore();
  } else if (t === 'magnet') {
    c.strokeStyle = '#e0483f';
    for (let i = 0; i < 3; i++) {
      const p = 1 - ((s.time * 0.6 + i / 3) % 1);
      c.globalAlpha = (1 - p) * p * (s.on ? 1.9 : 1.2);
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 20 + p * (MAGNET_R - 20), 0, 7);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  if (s.kick > 0 && (t === 'bumper' || t === 'tramp' || t === 'gate')) {
    c.globalAlpha = s.kick * 0.8;
    c.strokeStyle = '#fff6d8';
    c.lineWidth = 4;
    if (t === 'bumper') {
      c.beginPath();
      c.arc(0, 0, 17 + (1 - s.kick) * 9, 0, 7);
    } else path(c, [[-30, 0], [30, 0]]);
    c.stroke();
    c.globalAlpha = 1;
  }
}
