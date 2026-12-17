import { HOPPER_Y, Machine } from '../game/Machine';
import { BIN_TOP, CELL, PARTS, visualRot } from '../game/Parts';
import { LevelDef, Part } from '../game/types';
import { BOARD_H, BOARD_W, MARBLE_R } from '../physics/World';
import { Fx, label } from './fx';
import { drawLive, drawPart } from './partArt';
import {
  BRASS, canvas, Ctx, drawMark, fillPattern, INK, mapleTile, MARBLE, MarbleSprite, oakTile, paintBench, paintGear, paintMarble,
  rivet, rr, TEAL, vgrad, walnutTile,
} from './textures';

/** width of the brass frame around the board, in world units */
export const FRAME = 20;

export interface View {
  w: number;
  h: number;
  dpr: number;
  /** css pixels per world unit, and the css position of world 0,0 */
  scale: number;
  ox: number;
  oy: number;
}

export interface Scene {
  level: LevelDef;
  machine: Machine | null;
  parts: Part[];
  /** interpolation between the last two fixed steps */
  alpha: number;
  time: number;
  running: boolean;
  selected: number;
  ghost: { part: Part; ok: boolean; lift: number } | null;
  hints: Part[];
  grid: boolean;
  tinker: boolean;
  binPunch: number[];
  kicks: number[];
  gear: number;
}

const GEARS = [
  { x: -42, y: 150, r: 74, n: 16, k: 1, a: 0 },
  { x: -66, y: 268, r: 48, n: 10, k: -1.6, a: 0.2 },
  { x: BOARD_W + 46, y: 430, r: 82, n: 18, k: -0.9, a: 0 },
  { x: BOARD_W + 62, y: 300, r: 52, n: 11, k: 1.47, a: 0.15 },
  { x: -50, y: 590, r: 56, n: 12, k: -1.2, a: 0 },
];

export class Renderer {
  readonly ctx: Ctx;
  view: View = { w: 1, h: 1, dpr: 1, scale: 1, ox: 0, oy: 0 };
  fx = new Fx();
  low = false;
  private bench: HTMLCanvasElement | null = null;
  private board: HTMLCanvasElement | null = null;
  private boardKey: LevelDef | null = null;
  private gears: HTMLCanvasElement[] = [];
  private marbles: MarbleSprite[] = [];
  private sprites = new Map<string, HTMLCanvasElement>();
  private trails = new Map<number, number[]>();
  private bold = false;

  constructor(readonly el: HTMLCanvasElement) {
    this.ctx = el.getContext('2d', { alpha: false })!;
  }

  setView(v: View, boldMarks: boolean): void {
    const same = v.w === this.view.w && v.h === this.view.h && v.dpr === this.view.dpr && this.bench;
    const scaled = v.scale !== this.view.scale || !same || boldMarks !== this.bold;
    this.view = v;
    this.bold = boldMarks;
    if (!same) {
      this.el.width = Math.round(v.w * v.dpr);
      this.el.height = Math.round(v.h * v.dpr);
      this.bench = paintBench(this.el.width, this.el.height, v.dpr);
    }
    if (scaled) {
      const k = v.scale * v.dpr;
      this.sprites.clear();
      this.marbles = MARBLE.map((_, i) => paintMarble(i, MARBLE_R * k, boldMarks));
      this.gears = GEARS.map((g) => paintGear(g.r * k, g.n));
      this.boardKey = null;
    }
  }

  get marbleSprites(): MarbleSprite[] {
    return this.marbles;
  }

  /** Cached art of one part, with its drop shadow baked in. */
  private sprite(p: Part): HTMLCanvasElement {
    const r = visualRot(p);
    const key = p.t + p.c + '/' + r;
    let s = this.sprites.get(key);
    if (!s) {
      const k = this.view.scale * this.view.dpr;
      const size = 160 * k;
      const [c, x] = canvas(size, size);
      const [raw, y] = canvas(size, size);
      y.translate(size / 2, size / 2);
      y.scale(k, k);
      y.rotate((r * Math.PI) / 12);
      drawPart(y, p.t, p.c);
      x.shadowColor = 'rgba(66,32,6,.5)';
      x.shadowBlur = 7 * k;
      x.shadowOffsetX = 5 * k;
      x.shadowOffsetY = 8 * k;
      x.drawImage(raw, 0, 0);
      this.sprites.set(key, (s = c));
    }
    return s;
  }

  draw(s: Scene): void {
    const { ctx: c, view: v } = this;
    const k = v.scale * v.dpr;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.drawImage(this.bench!, 0, 0);
    if (this.boardKey !== s.level) {
      this.board = this.paintBoard(s.level);
      this.boardKey = s.level;
      this.trails.clear();
    }
    const sh = this.low ? 0 : this.fx.shake * 9;
    const ox = (v.ox + (Math.random() - 0.5) * sh) * v.dpr;
    const oy = (v.oy + (Math.random() - 0.5) * sh) * v.dpr;

    GEARS.forEach((g, i) => {
      const img = this.gears[i];
      c.save();
      c.translate(ox + g.x * k, oy + g.y * k);
      c.save();
      c.globalAlpha = 0.35;
      c.translate(7 * k, 10 * k);
      c.beginPath();
      c.arc(0, 0, g.r * 0.94 * k, 0, 7);
      c.fillStyle = '#1d0c02';
      c.fill();
      c.restore();
      c.rotate(s.gear * g.k + g.a);
      c.drawImage(img, -img.width / 2, -img.height / 2);
      c.restore();
    });
    const pad = FRAME + 24;
    c.drawImage(this.board!, Math.round(ox - pad * k), Math.round(oy - pad * k));
    c.setTransform(k, 0, 0, k, ox, oy);

    if (s.grid) this.drawGrid(c);
    for (const h of s.hints) this.drawGhost(c, h, 'hint', s.time);

    const size = 160;
    s.parts.forEach((p, i) => {
      const x = p.x * CELL;
      const y = p.y * CELL;
      const kick = s.kicks[i] ?? 0;
      const img = this.sprite(p);
      c.save();
      c.translate(x, y);
      if (s.tinker || s.selected === i) {
        c.save();
        const pulse = 0.5 + 0.5 * Math.sin(s.time * 6);
        c.rotate((visualRot(p) * Math.PI) / 12);
        const I = PARTS[p.t];
        c.lineWidth = s.selected === i ? 4 : 2.5;
        c.setLineDash([9, 6]);
        c.lineDashOffset = -s.time * 24;
        c.strokeStyle = s.selected === i ? TEAL : `rgba(20,184,166,${0.45 + pulse * 0.5})`;
        rr(c, -I.w / 2 - 9, -I.h / 2 - 9, I.w + 18, I.h + 18, 14);
        c.fillStyle = s.selected === i ? 'rgba(20,184,166,.2)' : 'rgba(20,184,166,.08)';
        c.fill();
        c.stroke();
        c.restore();
      }
      if (kick > 0) c.scale(1 + kick * 0.07, 1 + kick * 0.07);
      c.drawImage(img, -size / 2, -size / 2, size, size);
      c.rotate((visualRot(p) * Math.PI) / 12);
      if (p.t !== 'splitter')
        drawLive(c, p.t, { time: s.time, on: s.running, side: p.r === 0 ? -1 : 1, kick, field: !s.running });
      c.restore();
    });

    const m = s.machine;
    if (m) this.drawMarbles(c, m, s, k);
    // splitter flaps sit above the marbles they push
    s.parts.forEach((p, i) => {
      if (p.t !== 'splitter') return;
      c.save();
      c.translate(p.x * CELL, p.y * CELL);
      drawLive(c, p.t, { time: s.time, on: s.running, side: m?.parity[i] ?? (p.r === 0 ? -1 : 1), kick: 0, field: false });
      c.restore();
    });
    this.drawBins(c, s, k);
    this.fx.drawHeap(c, this.marbles, 1 / k);
    this.drawHoppers(c, s, k);
    if (s.ghost) this.drawGhost(c, s.ghost.part, s.ghost.ok ? 'ok' : 'bad', s.time);
    this.fx.draw(c);
    this.fx.drawStamps(c);
  }

  private drawMarbles(c: Ctx, m: Machine, s: Scene, k: number): void {
    const d = this.marbles[0].half / k;
    const trail = m.combo >= 5 && !this.low;
    const live = m.world.marbles;
    for (const b of live) {
      if (!b.alive) continue;
      const img = this.marbles[b.color];
      const x = b.px + (b.x - b.px) * s.alpha;
      const y = b.py + (b.y - b.py) * s.alpha;
      c.drawImage(img.shadow, x - d + 4, y - d + 6, d * 2, d * 2);
    }
    if (trail) {
      c.lineCap = 'butt';
      for (const b of live) {
        if (!b.alive) continue;
        const x = b.px + (b.x - b.px) * s.alpha;
        const y = b.py + (b.y - b.py) * s.alpha;
        let t = this.trails.get(b.id);
        if (!t) this.trails.set(b.id, (t = []));
        t.push(x, y);
        if (t.length > 22) t.splice(0, 2);
        c.strokeStyle = MARBLE[b.color].base;
        const n = t.length / 2;
        for (let i = 1; i < n; i++) {
          c.globalAlpha = (i / n) * 0.55;
          c.lineWidth = (i / n) * 12;
          c.beginPath();
          c.moveTo(t[i * 2 - 2], t[i * 2 - 1]);
          c.lineTo(t[i * 2], t[i * 2 + 1]);
          c.stroke();
        }
      }
      c.globalAlpha = 1;
    }
    if (this.trails.size > 160 || (!trail && this.trails.size)) this.trails.clear();
    for (const b of live) {
      if (!b.alive) continue;
      const img = this.marbles[b.color];
      const x = b.px + (b.x - b.px) * s.alpha;
      const y = b.py + (b.y - b.py) * s.alpha;
      c.drawImage(img.body, x - d, y - d, d * 2, d * 2);
      c.save();
      c.translate(x, y);
      c.rotate(b.roll);
      c.drawImage(img.mark, -d, -d, d * 2, d * 2);
      c.restore();
      c.drawImage(img.gloss, x - d, y - d, d * 2, d * 2);
    }
  }

  private drawGrid(c: Ctx): void {
    c.fillStyle = 'rgba(122,77,20,.42)';
    for (let y = 4; y <= 25; y++)
      for (let x = 1; x < 26; x++) {
        c.beginPath();
        c.arc(x * CELL, y * CELL, 2, 0, 7);
        c.fill();
      }
  }

  private drawGhost(c: Ctx, p: Part, mode: 'ok' | 'bad' | 'hint', time: number): void {
    const I = PARTS[p.t];
    c.save();
    c.translate(p.x * CELL, p.y * CELL);
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    c.globalAlpha = mode === 'hint' ? 0.35 + pulse * 0.25 : 0.88;
    c.drawImage(this.sprite(p), -80, -80, 160, 160);
    c.globalAlpha = 1;
    c.rotate((visualRot(p) * Math.PI) / 12);
    c.setLineDash([8, 6]);
    c.lineDashOffset = -time * 22;
    c.lineWidth = 3.5;
    c.strokeStyle = mode === 'bad' ? '#dc2626' : mode === 'ok' ? '#16a34a' : TEAL;
    c.fillStyle = mode === 'bad' ? 'rgba(220,38,38,.28)' : mode === 'ok' ? 'rgba(34,197,94,.18)' : 'rgba(20,184,166,.12)';
    rr(c, -I.w / 2 - 9, -I.h / 2 - 9, I.w + 18, I.h + 18, 14);
    c.fill();
    c.stroke();
    if (mode === 'bad') {
      c.setLineDash([]);
      c.lineCap = 'round';
      c.strokeStyle = '#fff';
      for (const w of [9, 5]) {
        c.lineWidth = w;
        if (w === 5) c.strokeStyle = '#dc2626';
        c.beginPath();
        c.moveTo(-9, -9);
        c.lineTo(9, 9);
        c.moveTo(9, -9);
        c.lineTo(-9, 9);
        c.stroke();
      }
    }
    c.restore();
  }

  private drawBins(c: Ctx, s: Scene, k: number): void {
    const m = s.machine;
    const half = this.marbles[0].half / k;
    s.level.bins.forEach((b, i) => {
      const x = b.x * CELL + 3;
      const w = b.w * CELL - 6;
      const n = m?.binCount[i] ?? 0;
      const done = n >= b.n && !m?.opt.demo;
      const pal = MARBLE[b.c];
      const top = BIN_TOP + 22;
      const bot = BOARD_H - 3;
      // marbles piled up behind the glass
      const per = Math.max(1, Math.floor((w - 10) / 17));
      const rows = 3;
      const shown = Math.min(per * rows, m?.opt.demo ? (n >> 1) % (per * rows + 1) : Math.ceil((n / b.n) * per * rows));
      const img = this.marbles[b.c];
      for (let j = 0; j < shown; j++) {
        const r = Math.floor(j / per);
        const px = x + 14 + (j % per) * 17 + (r % 2) * 5;
        const py = bot - 12 - r * 15;
        if (px > x + w - 8) continue;
        c.drawImage(img.body, px - half, py - half, half * 2, half * 2);
        c.drawImage(img.gloss, px - half, py - half, half * 2, half * 2);
      }
      // coloured glass front
      rr(c, x, top, w, bot - top, 9);
      c.globalAlpha = 0.4;
      c.fillStyle = vgrad(c, top, bot, [pal.light, pal.base, pal.dark]);
      c.fill();
      c.globalAlpha = 1;
      c.lineWidth = 7;
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth = 3.6;
      c.strokeStyle = done ? '#fff3c0' : pal.base;
      c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.7)';
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x + 10, top + 12);
      c.lineTo(x + 10, bot - 22);
      c.stroke();
      // colour plate on the rim
      const cx = x + w / 2;
      rr(c, cx - 17, top - 14, 34, 25, 8);
      c.fillStyle = pal.base;
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = INK;
      c.stroke();
      c.save();
      c.translate(cx, top - 1.5);
      drawMark(c, b.c, 7, b.c === 2 || b.c === 3 ? INK : '#fff');
      c.restore();
      // counter
      const punch = s.binPunch[i] ?? 0;
      c.save();
      c.translate(cx, (top + bot) / 2 + 9);
      c.scale(1 + punch * 0.3, 1 + punch * 0.3);
      if (m?.opt.demo) label(c, String(n), 0, 0, 27, '#fff');
      else if (done) {
        label(c, '✓', 0, 0, 34, '#eafff0');
      } else label(c, m ? `${n}/${b.n}` : String(b.n), 0, 0, w < 90 && b.n > 99 ? 18 : w < 110 ? 21 : 25, '#fff');
      c.restore();
    });
  }

  private drawHoppers(c: Ctx, s: Scene, k: number): void {
    const half = this.marbles[0].half / k;
    const slots = [[0, 50], [-7, 35], [10, 33], [-16, 20], [1, 18], [18, 18], [-9, 3], [9, 3], [-25, 4], [25, 4]];
    s.level.hoppers.forEach((h, i) => {
      const x = h.x * CELL;
      const q = s.machine?.queues[i];
      const left = q ? q.length : h.n;
      const wob = s.running && left ? Math.sin(s.time * 34) * 0.5 : 0;
      c.save();
      c.translate(x + wob, 4);
      for (let j = Math.min(left, slots.length) - 1; j >= 0; j--) {
        const col = q ? q[j] : h.mix ? Number(h.pat[(j * 7 + (j >> 1)) % h.pat.length]) : Number(h.pat[j % h.pat.length]);
        const img = this.marbles[col];
        const [px, py] = slots[j];
        for (const layer of [img.body, img.mark, img.gloss]) c.drawImage(layer, px - half, py - half, half * 2, half * 2);
      }
      c.lineJoin = 'round';
      c.lineCap = 'round';
      const shape = (): void => {
        c.beginPath();
        c.moveTo(-40, -8);
        c.lineTo(-14, 40);
        c.lineTo(-14, HOPPER_Y - 18);
        c.lineTo(14, HOPPER_Y - 18);
        c.lineTo(14, 40);
        c.lineTo(40, -8);
      };
      shape();
      const g = c.createLinearGradient(-40, 0, 40, 0);
      g.addColorStop(0, 'rgba(220,250,255,.5)');
      g.addColorStop(0.3, 'rgba(190,235,240,.12)');
      g.addColorStop(1, 'rgba(140,205,215,.34)');
      c.fillStyle = g;
      c.fill();
      for (const sd of [-1, 1])
        for (const [col, lw] of [[INK, 8.4], ['#8fd8de', 4.6], ['rgba(255,255,255,.9)', 1.4]] as const) {
          c.beginPath();
          c.moveTo(40 * sd, -8);
          c.lineTo(14 * sd, 40);
          c.lineTo(14 * sd, HOPPER_Y - 18);
          c.strokeStyle = col;
          c.lineWidth = lw;
          c.stroke();
        }
      c.strokeStyle = 'rgba(255,255,255,.85)';
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(-26, 4);
      c.lineTo(-13, 27);
      c.stroke();
      rr(c, -20, 36, 40, 10, 4);
      c.fillStyle = vgrad(c, 36, 46, BRASS);
      c.fill();
      c.lineWidth = 2.4;
      c.strokeStyle = INK;
      c.stroke();
      if (!s.machine?.opt.demo) {
        // remaining count on a little paper tag
        const tx = h.x > 22 ? -56 : 56;
        c.save();
        c.translate(tx, 24);
        c.rotate(h.x > 22 ? -0.07 : 0.07);
        rr(c, -19, -12, 38, 24, 6);
        c.fillStyle = '#fdf6e3';
        c.fill();
        c.lineWidth = 2.4;
        c.stroke();
        c.fillStyle = INK;
        c.font = '17px "Lilita One", Impact, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(String(left), 0, 1);
        c.restore();
      }
      c.restore();
    });
  }

  /** Everything that never moves: frame, maple back panel, wooden bars, inside of the boxes. */
  private paintBoard(level: LevelDef): HTMLCanvasElement {
    const k = this.view.scale * this.view.dpr;
    const pad = FRAME + 24;
    const [cv, c] = canvas((BOARD_W + pad * 2) * k, (BOARD_H + pad * 2) * k);
    c.scale(k, k);
    c.translate(pad, pad);
    const F = FRAME;
    // frame
    c.save();
    c.shadowColor = 'rgba(25,9,0,.7)';
    c.shadowBlur = 22 * k;
    c.shadowOffsetX = 6 * k;
    c.shadowOffsetY = 11 * k;
    rr(c, -F, -F, BOARD_W + F * 2, BOARD_H + F * 2, 22);
    c.fillStyle = '#8a5a18';
    c.fill();
    c.restore();
    const g = c.createLinearGradient(-F, -F, BOARD_W * 0.7, BOARD_H + F);
    ['#fff0b5', '#e0ae4e', '#a87222', '#f0cc72', '#bd8730', '#86571a'].forEach((x, i) => g.addColorStop(i / 5, x));
    rr(c, -F, -F, BOARD_W + F * 2, BOARD_H + F * 2, 22);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 3.4;
    c.strokeStyle = INK;
    c.stroke();
    rr(c, -F + 4, -F + 4, BOARD_W + F * 2 - 8, BOARD_H + F * 2 - 8, 18);
    c.lineWidth = 1.8;
    c.strokeStyle = 'rgba(255,250,215,.75)';
    c.stroke();
    // maple panel
    rr(c, -4, -4, BOARD_W + 8, BOARD_H + 8, 10);
    c.fillStyle = INK;
    c.fill();
    c.save();
    rr(c, 0, 0, BOARD_W, BOARD_H, 8);
    c.clip();
    for (let i = 0; i < 4; i++) {
      // panel boards are laid upright: rotate the grain
      c.save();
      c.translate(i * 156, 0);
      c.rotate(Math.PI / 2);
      fillPattern(c, mapleTile(), 1.5, i * 97, i * 61);
      c.fillRect(0, -156, BOARD_H, 156);
      c.restore();
      c.fillStyle = 'rgba(140,95,45,.28)';
      if (i) c.fillRect(i * 156 - 1, 0, 2, BOARD_H);
      c.fillStyle = 'rgba(255,255,245,.5)';
      if (i) c.fillRect(i * 156 + 1, 0, 1.4, BOARD_H);
    }
    // blueprint lines etched into the panel
    c.strokeStyle = 'rgba(150,100,45,.16)';
    c.lineWidth = 1.5;
    for (const r of [120, 190, 196]) {
      c.beginPath();
      c.arc(BOARD_W / 2, 340, r, 0, 7);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(BOARD_W / 2, 110);
    c.lineTo(BOARD_W / 2, 570);
    c.moveTo(60, 340);
    c.lineTo(BOARD_W - 60, 340);
    c.stroke();
    c.fillStyle = 'rgba(130,85,35,.2)';
    for (let y = 4; y <= 25; y++)
      for (let x = 1; x < 26; x++) {
        c.beginPath();
        c.arc(x * CELL, y * CELL, 1.5, 0, 7);
        c.fill();
      }
    const sun = c.createLinearGradient(0, 0, BOARD_W, BOARD_H);
    sun.addColorStop(0, 'rgba(255,250,220,.5)');
    sun.addColorStop(0.5, 'rgba(255,235,190,0)');
    sun.addColorStop(1, 'rgba(120,65,20,.24)');
    c.fillStyle = sun;
    c.fillRect(0, 0, BOARD_W, BOARD_H);
    // inner shadow cast by the frame
    for (const [x, y, w, h, gx, gy] of [[0, 0, BOARD_W, 26, 0, 26], [0, 0, 20, BOARD_H, 20, 0]] as const) {
      const ig = c.createLinearGradient(0, 0, gx, gy);
      ig.addColorStop(0, 'rgba(80,38,8,.55)');
      ig.addColorStop(1, 'rgba(80,38,8,0)');
      c.fillStyle = ig;
      c.fillRect(x, y, w, h);
    }
    // floor tray
    fillPattern(c, walnutTile(), 0.9);
    c.fillRect(0, BIN_TOP + 48, BOARD_W, 60);
    c.fillStyle = vgrad(c, BIN_TOP + 48, BOARD_H, ['rgba(25,10,0,.65)', 'rgba(25,10,0,.15)']);
    c.fillRect(0, BIN_TOP + 48, BOARD_W, 60);
    c.fillStyle = 'rgba(255,225,170,.5)';
    c.fillRect(0, BIN_TOP + 46, BOARD_W, 2);
    // box interiors
    for (const b of level.bins) {
      const x = b.x * CELL + 3;
      const w = b.w * CELL - 6;
      rr(c, x, BIN_TOP + 6, w, BOARD_H - BIN_TOP - 9, 9);
      c.fillStyle = vgrad(c, BIN_TOP, BOARD_H, ['#3a2210', '#1f1007']);
      c.fill();
      c.globalAlpha = 0.45;
      c.fillStyle = vgrad(c, BIN_TOP, BOARD_H, [MARBLE[b.c].base, MARBLE[b.c].dark]);
      c.fill();
      c.globalAlpha = 1;
      c.lineWidth = 4;
      c.strokeStyle = INK;
      c.stroke();
    }
    c.restore();
    // wooden obstacles
    for (const w of level.walls) {
      const ax = w[0] * CELL;
      const ay = w[1] * CELL;
      const len = Math.hypot((w[2] - w[0]) * CELL, (w[3] - w[1]) * CELL);
      c.save();
      c.translate(ax, ay);
      c.rotate(Math.atan2(w[3] - w[1], w[2] - w[0]));
      c.save();
      c.shadowColor = 'rgba(66,32,6,.55)';
      c.shadowBlur = 7 * k;
      c.shadowOffsetX = 5 * k;
      c.shadowOffsetY = 8 * k;
      rr(c, -8, -8, len + 16, 16, 7);
      c.fillStyle = INK;
      c.fill();
      c.restore();
      fillPattern(c, oakTile(), 0.45);
      c.fill();
      c.fillStyle = vgrad(c, -8, 8, ['rgba(90,45,15,.35)', 'rgba(70,30,8,.6)', 'rgba(40,15,0,.8)']);
      c.fill();
      c.lineWidth = 2.8;
      c.strokeStyle = INK;
      c.stroke();
      c.strokeStyle = 'rgba(255,225,175,.55)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(0, -4.6);
      c.lineTo(len, -4.6);
      c.stroke();
      rivet(c, 1, 0, 3.6);
      rivet(c, len - 1, 0, 3.6);
      c.restore();
    }
    // brass pipe the hoppers hang from
    rr(c, -2, -10, BOARD_W + 4, 15, 4);
    c.fillStyle = vgrad(c, -10, 5, ['#b9822b', '#ffeeb0', '#d7a242', '#7a4d14']);
    c.fill();
    c.lineWidth = 2.4;
    c.strokeStyle = INK;
    c.stroke();
    // rivets and corner plates
    const edge = F / 2 + 1;
    for (let x = 60; x < BOARD_W - 30; x += 72) {
      rivet(c, x, -edge - 1, 3.8);
      rivet(c, x, BOARD_H + edge, 3.8);
    }
    for (let y = 60; y < BOARD_H - 30; y += 75) {
      rivet(c, -edge, y, 3.8);
      rivet(c, BOARD_W + edge, y, 3.8);
    }
    for (const [x, y, sx, sy] of [[-F, -F, 1, 1], [BOARD_W + F, -F, -1, 1], [-F, BOARD_H + F, 1, -1], [BOARD_W + F, BOARD_H + F, -1, -1]]) {
      c.save();
      c.translate(x, y);
      c.scale(sx, sy);
      c.beginPath();
      c.moveTo(3, 46);
      c.lineTo(3, 20);
      c.quadraticCurveTo(3, 3, 20, 3);
      c.lineTo(46, 3);
      c.lineTo(38, 17);
      c.lineTo(17, 38);
      c.closePath();
      c.fillStyle = sy > 0 ? '#f7d987' : '#c08a33';
      c.fill();
      c.lineWidth = 2.6;
      c.strokeStyle = INK;
      c.stroke();
      c.restore();
      rivet(c, x + sx * 14, y + sy * 14, 4.6);
    }
    return cv;
  }

  /** Part icon for the tray and menus. */
  icon(el: HTMLCanvasElement, p: Pick<Part, 't' | 'c'>, css: number): void {
    const d = Math.min(2, window.devicePixelRatio || 1);
    el.width = css * d;
    el.height = css * d;
    const c = el.getContext('2d')!;
    const I = PARTS[p.t];
    const s = Math.min((css * d * 0.86) / Math.max(I.w, I.h + 8), (css * d) / 62);
    c.translate((css * d) / 2, (css * d) / 2 + (p.t === 'tramp' ? -6 * s : 0));
    c.scale(s, s);
    drawPart(c, p.t, p.c);
    drawLive(c, p.t, { time: 0, on: false, side: -1, kick: 0, field: false });
  }

  /** Small picture of a saved machine. */
  thumb(el: HTMLCanvasElement, level: LevelDef, parts: Part[]): void {
    const W = 156;
    el.width = W;
    el.height = 180;
    const c = el.getContext('2d')!;
    c.scale(W / BOARD_W, W / BOARD_W);
    fillPattern(c, mapleTile(), 1.5);
    c.fillRect(0, 0, BOARD_W, BOARD_H);
    c.lineCap = 'round';
    for (const w of level.walls) {
      c.strokeStyle = '#6b4a2f';
      c.lineWidth = 16;
      c.beginPath();
      c.moveTo(w[0] * CELL, w[1] * CELL);
      c.lineTo(w[2] * CELL, w[3] * CELL);
      c.stroke();
    }
    for (const b of level.bins) {
      rr(c, b.x * CELL + 3, BIN_TOP, b.w * CELL - 6, 92, 9);
      c.fillStyle = MARBLE[b.c].base;
      c.fill();
      c.lineWidth = 6;
      c.strokeStyle = INK;
      c.stroke();
    }
    for (const h of level.hoppers) {
      c.beginPath();
      c.moveTo(h.x * CELL - 42, 0);
      c.lineTo(h.x * CELL + 42, 0);
      c.lineTo(h.x * CELL + 13, 70);
      c.lineTo(h.x * CELL - 13, 70);
      c.closePath();
      c.fillStyle = '#9fdde2';
      c.fill();
      c.stroke();
    }
    for (const p of parts) {
      c.save();
      c.translate(p.x * CELL, p.y * CELL);
      c.rotate((visualRot(p) * Math.PI) / 12);
      drawPart(c, p.t, p.c);
      c.restore();
    }
  }
}
