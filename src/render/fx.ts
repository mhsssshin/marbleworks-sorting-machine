import { BOARD_H, BOARD_W } from '../physics/World';
import { canvas, Ctx, INK, MARBLE, MarbleSprite } from './textures';

const MAX = 120;
const puffs = new Map<string, HTMLCanvasElement>();
/** soft round puff of one colour */
function puff(color: string): HTMLCanvasElement {
  let p = puffs.get(color);
  if (!p) {
    const [cv, c] = canvas(48, 48);
    const g = c.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, '#000');
    g.addColorStop(0.35, 'rgba(0,0,0,.75)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 48, 48);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = color;
    c.fillRect(0, 0, 48, 48);
    puffs.set(color, (p = cv));
  }
  return p;
}
interface P {
  kind: 'spark' | 'dust' | 'ring' | 'paper' | 'text';
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number;
  color: string; text: string; spin: number;
}
interface Stamp { text: string; t: number; dur: number; color: string; x: number; y: number; size: number }
interface Fallen { x: number; y: number; sx: number; sy: number; t: number; color: number; rot: number }

/** Pooled particles, stamps, screen shake and the heap of spilled marbles. Purely visual. */
export class Fx {
  private pool: P[] = [];
  private stamps: Stamp[] = [];
  heap: Fallen[] = [];
  private cols = new Float32Array(44);
  shake = 0;
  /** speed lines around the board after a successful tinker */
  focus = 0;

  reset(): void {
    this.pool.length = 0;
    this.stamps.length = 0;
    this.clearHeap();
    this.shake = 0;
    this.focus = 0;
  }
  clearHeap(): void {
    this.heap.length = 0;
    this.cols.fill(0);
  }

  private add(p: Partial<P> & Pick<P, 'kind' | 'x' | 'y'>): void {
    if (this.pool.length >= MAX) this.pool.shift();
    const life = p.life ?? 0.5;
    this.pool.push({ vx: 0, vy: 0, size: 3, color: '#fff', text: '', spin: 0, max: life, ...p, life });
  }

  sparks(x: number, y: number, n: number, color = '#ffe9a3', speed = 150): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.16 + Math.random() * 0.2, color, size: 1.4 + Math.random() * 1.4 });
    }
  }
  dust(x: number, y: number, n: number, color = 'rgba(225,200,160,.8)'): void {
    for (let i = 0; i < n; i++)
      this.add({ kind: 'dust', x: x + (Math.random() - 0.5) * 24, y, vx: (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 60, life: 0.5 + Math.random() * 0.5, color, size: 6 + Math.random() * 9 });
  }
  ring(x: number, y: number, size: number, color = '#f1c75e', life = 0.55): void {
    this.add({ kind: 'ring', x, y, size, color, life });
  }
  text(x: number, y: number, text: string, color: string, size = 20): void {
    this.add({ kind: 'text', x, y, vy: -52, text, color, size, life: 0.95 });
  }
  confetti(x: number, y: number, n: number, spread = 420): void {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const v = spread * (0.5 + Math.random() * 0.7);
      this.add({
        kind: 'paper', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.5 + Math.random() * 1.1,
        color: [...MARBLE.map((m) => m.base), '#fff3d0', '#e9bf5c'][i % 7], size: 5 + Math.random() * 5, spin: (Math.random() - 0.5) * 14,
      });
    }
  }
  stamp(text: string, color: string, x = BOARD_W / 2, y = 250, size = 84, dur = 1.15): void {
    this.stamps = this.stamps.filter((s) => Math.abs(s.y - y) > 60);
    this.stamps.push({ text, color, x, y, size, dur, t: 0 });
  }

  /** A spilled marble hops out and settles on the floor heap. */
  spill(x: number, y: number, color: number): void {
    if (this.heap.length > 150) return;
    let c = Math.max(0, Math.min(43, Math.round(x / 14.2 + (Math.random() - 0.5) * 9)));
    // roll towards the lower neighbour so the heap spreads like a real one
    for (let i = 0; i < 8; i++) {
      const l = c > 0 ? this.cols[c - 1] : 1e9;
      const r = c < 43 ? this.cols[c + 1] : 1e9;
      if (l < this.cols[c] && l <= r) c--;
      else if (r < this.cols[c]) c++;
      else break;
    }
    const ty = BOARD_H - 3 - this.cols[c];
    this.cols[c] += 12.5;
    this.heap.push({ x: 7 + c * 14.2 + (Math.random() - 0.5) * 3, y: ty, sx: x, sy: Math.min(y, BOARD_H - 20), t: 0, color, rot: Math.random() * 6 });
  }

  /** Jam: whatever is left in the hopper pours onto the floor. */
  flood(colors: number[], n: number): void {
    for (let i = 0; i < n; i++) {
      this.spill(40 + Math.random() * (BOARD_W - 80), 560, colors[i % colors.length]);
      const h = this.heap[this.heap.length - 1];
      if (h) {
        h.sy = -20 - Math.random() * 260;
        h.t = -i * 0.018;
      }
    }
  }

  update(dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.focus = Math.max(0, this.focus - dt * 1.5);
    let w = 0;
    for (const p of this.pool) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'spark') p.vy += 500 * dt;
      else if (p.kind === 'paper') {
        p.vy += 420 * dt;
        p.vx *= 1 - 1.6 * dt;
        if (p.vy > 130) p.vy = 130;
      }
      this.pool[w++] = p;
    }
    this.pool.length = w;
    for (const s of this.stamps) s.t += dt;
    this.stamps = this.stamps.filter((s) => s.t < s.dur);
    for (const h of this.heap) if (h.t < 1) h.t = Math.min(1, h.t + dt * 1.9);
  }

  drawHeap(c: Ctx, sprites: MarbleSprite[], k: number): void {
    for (const h of this.heap) {
      const t = Math.max(0, h.t);
      const x = h.sx + (h.x - h.sx) * t;
      // one hop, then a smaller one
      const hop = t < 0.65 ? Math.sin((t / 0.65) * Math.PI) * 46 : Math.abs(Math.sin(((t - 0.65) / 0.35) * Math.PI)) * 9;
      const y = h.sy + (h.y - h.sy) * Math.min(1, t * 1.5) - (h.sy > 300 ? hop : hop * 0.3);
      const s = sprites[h.color];
      const d = s.half * k;
      c.drawImage(s.body, x - d, y - d, d * 2, d * 2);
      c.save();
      c.translate(x, y);
      c.rotate(h.rot + t * 3);
      c.drawImage(s.mark, -d, -d, d * 2, d * 2);
      c.restore();
      c.drawImage(s.gloss, x - d, y - d, d * 2, d * 2);
    }
  }

  draw(c: Ctx): void {
    for (const p of this.pool) {
      const k = p.life / p.max;
      c.globalAlpha = Math.min(1, k * 1.8);
      if (p.kind === 'spark') {
        c.strokeStyle = p.color;
        c.lineWidth = p.size;
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
        c.stroke();
        c.fillStyle = '#fffbe8';
        c.beginPath();
        c.arc(p.x, p.y, p.size * 0.8, 0, 7);
        c.fill();
      } else if (p.kind === 'dust') {
        const d = p.size * (3.6 - k * 1.8);
        c.drawImage(puff(p.color), p.x - d, p.y - d, d * 2, d * 2);
      } else if (p.kind === 'ring') {
        const e = 1 - k * k * k;
        c.strokeStyle = p.color;
        c.lineWidth = 9 * k + 0.5;
        c.beginPath();
        c.arc(p.x, p.y, p.size * (0.25 + e), 0, 7);
        c.stroke();
        c.strokeStyle = 'rgba(255,252,235,.9)';
        c.lineWidth = 3.5 * k + 0.3;
        c.stroke();
      } else if (p.kind === 'paper') {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.spin * p.life);
        c.fillStyle = p.color;
        c.fillRect(-p.size / 2, (-p.size / 3) * Math.cos(p.life * 9), p.size, p.size * 0.62 * Math.cos(p.life * 9));
        c.restore();
      } else label(c, p.text, p.x, p.y, p.size * (k > 0.85 ? 1 + (k - 0.85) * 3 : 1), p.color);
    }
    c.globalAlpha = 1;
  }

  drawStamps(c: Ctx): void {
    if (this.focus > 0) {
      c.globalAlpha = this.focus * 0.6;
      c.fillStyle = '#fff6d2';
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * 6.28 + (i % 3) * 0.05;
        const r0 = 300 + ((i * 53) % 90);
        c.beginPath();
        c.moveTo(312 + Math.cos(a) * r0, 340 + Math.sin(a) * r0);
        c.lineTo(312 + Math.cos(a - 0.03) * 1500, 340 + Math.sin(a - 0.03) * 1500);
        c.lineTo(312 + Math.cos(a + 0.03) * 1500, 340 + Math.sin(a + 0.03) * 1500);
        c.fill();
      }
      c.globalAlpha = 1;
    }
    for (const s of this.stamps) {
      const inT = Math.min(1, s.t / 0.16);
      const out = Math.min(1, (s.dur - s.t) / 0.25);
      c.save();
      c.globalAlpha = Math.min(inT * 1.5, out);
      c.translate(s.x, s.y);
      c.rotate(-0.1);
      const k = 1 + (1 - inT) * 1.6;
      c.scale(k, k);
      c.font = `${s.size}px "Lilita One", Impact, sans-serif`;
      const w = Math.min(560, c.measureText(s.text).width);
      c.shadowColor = 'rgba(40,14,0,.55)';
      c.shadowBlur = 26;
      c.shadowOffsetY = 12;
      c.lineWidth = 7;
      c.strokeStyle = s.color;
      c.fillStyle = 'rgba(255,249,232,.97)';
      c.beginPath();
      c.roundRect(-w / 2 - 26, -s.size * 0.62, w + 52, s.size * 1.24, 18);
      c.fill();
      c.shadowColor = 'transparent';
      c.stroke();
      c.lineWidth = 2.5;
      c.beginPath();
      c.roundRect(-w / 2 - 17, -s.size * 0.62 + 9, w + 34, s.size * 1.24 - 18, 11);
      c.stroke();
      c.fillStyle = s.color;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(s.text, 0, s.size * 0.05, 560);
      c.restore();
    }
  }
}

export function label(c: Ctx, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center'): void {
  c.font = `${size}px "Lilita One", Impact, sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.24;
  c.strokeStyle = 'rgba(30,12,2,.45)';
  c.strokeText(text, x, y + size * 0.07);
  c.strokeStyle = INK;
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
}
