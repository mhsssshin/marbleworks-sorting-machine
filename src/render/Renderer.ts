import type { Diagnosis } from '../game/Diagnosis';
import type { Zone } from '../game/Hints';
import { HOPPER_Y, Machine } from '../game/Machine';
import { drawDiagnosis } from './diagnosisArt';
import { BIN_TOP, CELL, PARTS, visualRot } from '../game/Parts';
import { LevelDef, Part } from '../game/types';
import { BOARD_H, BOARD_W, MARBLE_R } from '../physics/World';
import { Fx, label } from './fx';
import { clearLit, drawLit, LitSprite, lit, picture, withShadow } from './Art';
import { paintBackdrop, paintBinFront, paintBoard } from './backdrop';
import { drawLive, drawPart, glass } from './partArt';
import { canvas, Ctx, drawMark, INK, MARBLE, MarbleSprite, paintMarble, rr, TEAL } from './textures';

/** width of the brass frame around the board, in world units */
export const FRAME = 20;
/** margin around the board in its cached picture */
const PAD = FRAME + 24;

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
  /** a lit area of the board: the first hint step, or where to drop the first part */
  zone: Zone | null;
  diag: Diagnosis | null;
  grid: boolean;
  tinker: boolean;
  binPunch: number[];
  kicks: number[];
  gear: number;
}

/** start angle of wheel 2 so that its gaps meet the teeth of wheel 1, seen from wheel 1 at angle t */
const mesh = (t: number, n1: number, n2: number): number => t + Math.PI - (Math.PI - n1 * t) / n2;
// 16 and 11 teeth of the same size; speeds follow the tooth counts, so the pairs really mesh
const GEARS = [
  { x: -42, y: 150, r: 74, n: 16, k: 1, a: 0 },
  { x: -66, y: 257, r: 51, n: 11, k: -16 / 11, a: mesh(Math.atan2(107, -24), 16, 11) },
  { x: BOARD_W + 46, y: 430, r: 82, n: 16, k: -0.9, a: 0 },
  { x: BOARD_W + 62, y: 310, r: 56.4, n: 11, k: (0.9 * 16) / 11, a: mesh(Math.atan2(-120, 16), 16, 11) },
  { x: -50, y: 600, r: 56, n: 11, k: -1.2, a: 0 },
];

export class Renderer {
  readonly ctx: Ctx;
  view: View = { w: 1, h: 1, dpr: 1, scale: 1, ox: 0, oy: 0 };
  fx = new Fx();
  low = false;
  private bench: HTMLCanvasElement | null = null;
  private board: HTMLCanvasElement | null = null;
  private boardKey: LevelDef | null = null;
  private gears: LitSprite[] = [];
  private marbles: MarbleSprite[] = [];
  private sprites = new Map<string, HTMLCanvasElement>();
  private glassPane: HTMLCanvasElement | null = null;
  private trails = new Map<number, number[]>();
  private bold = false;

  constructor(readonly el: HTMLCanvasElement) {
    this.ctx = el.getContext('2d', { alpha: false })!;
  }

  setView(v: View, boldMarks: boolean): void {
    const same = v.w === this.view.w && v.h === this.view.h && v.dpr === this.view.dpr && this.bench;
    const moved = v.ox !== this.view.ox || v.oy !== this.view.oy || v.scale !== this.view.scale;
    const scaled = v.scale !== this.view.scale || !same || boldMarks !== this.bold;
    this.view = v;
    this.bold = boldMarks;
    if (!same) {
      this.el.width = Math.round(v.w * v.dpr);
      this.el.height = Math.round(v.h * v.dpr);
    }
    const k = v.scale * v.dpr;
    if (!same || moved) this.bench = paintBackdrop(this.el.width, this.el.height, v.dpr, v.ox * v.dpr, v.oy * v.dpr, k);
    if (scaled) {
      this.sprites.clear();
      clearLit();
      this.glassPane = null;
      this.marbles = MARBLE.map((_, i) => paintMarble(i, MARBLE_R * k, boldMarks));
      this.gears = GEARS.map((g) => lit(g.n === 16 ? 'gearA' : 'gearB', { k: (g.r / 80) * k, front: true }));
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
      const [raw, y] = canvas(size, size);
      y.translate(size / 2, size / 2);
      y.scale(k, k);
      drawPart(y, p.t, p.c, k, (r * Math.PI) / 12);
      s = withShadow(raw, k);
      this.sprites.set(key, s);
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
      this.board = paintBoard(s.level, k, PAD);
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
      c.globalAlpha = 0.42;
      c.translate(8 * k, 12 * k);
      c.beginPath();
      c.arc(0, 0, g.r * 0.92 * k, 0, 7);
      c.arc(0, 0, g.r * 0.62 * k, 0, 7, true);
      c.moveTo(g.r * 0.3 * k, 0);
      c.arc(0, 0, g.r * 0.3 * k, 0, 7);
      c.fillStyle = '#120500';
      c.fill();
      c.restore();
      c.rotate(s.gear * g.k + g.a);
      c.drawImage(img.img, -img.img.width / 2, -img.img.height / 2);
      c.restore();
    });
    c.drawImage(this.board!, Math.round(ox - PAD * k), Math.round(oy - PAD * k));
    c.setTransform(k, 0, 0, k, ox, oy);

    if (s.zone) this.drawZone(c, s.zone, s.time);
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
        drawLive(c, p.t, { time: s.time, on: s.running, side: p.r === 0 ? -1 : 1, kick, field: !s.running }, k);
      c.restore();
    });

    const m = s.machine;
    if (m) this.drawMarbles(c, m, s, k);
    // splitter flaps sit above the marbles they push
    s.parts.forEach((p, i) => {
      if (p.t !== 'splitter') return;
      c.save();
      c.translate(p.x * CELL, p.y * CELL);
      drawLive(c, p.t, { time: s.time, on: s.running, side: m?.parity[i] ?? (p.r === 0 ? -1 : 1), kick: 0, field: false }, k);
      c.restore();
    });
    this.drawBins(c, s, k);
    this.fx.drawHeap(c, this.marbles, 1 / k);
    this.drawHoppers(c, s, k);
    if (s.diag) drawDiagnosis(c, s.level, s.parts, s.diag);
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

  private drawZone(c: Ctx, z: Zone, time: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    rr(c, z.x + 4, z.y + 4, z.w - 8, z.h - 8, 18);
    c.fillStyle = `rgba(20,184,166,${0.12 + pulse * 0.1})`;
    c.fill();
    c.setLineDash([12, 9]);
    c.lineDashOffset = -time * 20;
    c.lineWidth = 3.5;
    c.strokeStyle = TEAL;
    c.stroke();
    c.setLineDash([]);
  }

  private drawGrid(c: Ctx): void {
    c.fillStyle = 'rgba(13,148,136,.75)';
    for (let y = 4; y <= 25; y++)
      for (let x = 1; x < 26; x++) {
        c.beginPath();
        c.arc(x * CELL, y * CELL, 2.7, 0, 7);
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
      const cx = x + w / 2;
      c.drawImage(this.binFront(w, bot - top, b.c, done, k), x - 12, top - 26, w + 24, bot - top + 38);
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

  /** Paper tag. A picture, because some GPUs drop a fill that lies on top of another one. */
  private tag(k: number): HTMLCanvasElement {
    let s = this.sprites.get('tag');
    if (!s) {
      const [cv, c] = canvas(50 * k, 36 * k);
      c.scale(k, k);
      c.translate(24, 17);
      rr(c, -19, -12, 38, 24, 6);
      c.fillStyle = '#fff8e4';
      c.shadowColor = 'rgba(50,22,4,.5)';
      c.shadowBlur = 3 * k;
      c.shadowOffsetX = 1.5 * k;
      c.shadowOffsetY = 2.5 * k;
      c.fill();
      c.shadowColor = 'transparent';
      c.lineWidth = 1.6;
      c.strokeStyle = '#b98a45';
      c.stroke();
      this.sprites.set('tag', (s = cv));
    }
    return s;
  }

  /** Cached box front with glass and the colour plate on its rim. */
  private binFront(w: number, h: number, color: number, done: boolean, k: number): HTMLCanvasElement {
    const key = `bin${w}/${color}${done}`;
    let s = this.sprites.get(key);
    if (!s) {
      const [cv, c] = canvas((w + 24) * k, (h + 38) * k);
      c.scale(k, k);
      c.translate(12 + w / 2, 26 + h / 2);
      paintBinFront(c, w, h, color, k, done);
      c.translate(0, -h / 2 - 1);
      c.shadowColor = 'rgba(30,10,0,.6)';
      c.shadowBlur = 5 * k;
      c.shadowOffsetY = 3 * k;
      drawLit(c, 'medal', { k, tint: MARBLE[color].base });
      c.shadowColor = 'transparent';
      drawMark(c, color, 7, color === 2 || color === 3 ? MARBLE[color].ink : '#fff');
      this.sprites.set(key, (s = cv));
    }
    return s;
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
      if (!this.glassPane) {
        const [cv, g] = canvas(110 * k, 90 * k);
        this.glassPane = cv;
        g.scale(k, k);
        g.translate(55, 20);
        glass(g, [[40, -8], [14, 40], [14, HOPPER_Y - 18]]);
        const [rod, q] = canvas(110 * k, 90 * k);
        q.scale(k, k);
        q.translate(55, 20);
        drawLit(q, 'hopper', { k });
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(withShadow(rod, k, 0.7), 0, 0);
      }
      c.drawImage(this.glassPane, -55, -20, 110, 90);
      if (!s.machine?.opt.demo) {
        // remaining count on a little paper tag
        const tx = h.x > 22 ? -56 : 56;
        c.save();
        c.translate(tx, 24);
        c.rotate(h.x > 22 ? -0.07 : 0.07);
        c.drawImage(this.tag(k), -24, -17, 50, 36);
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
    const [raw, x] = canvas(el.width, el.height);
    x.setTransform(c.getTransform());
    drawPart(x, p.t, p.c, s, 0);
    drawLive(x, p.t, { time: 0, on: false, side: -1, kick: 0, field: false }, s);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(withShadow(raw, s, 0.45), 0, 0);
  }

  /** Small picture of a saved machine; with `diag`, the larger failure map. */
  thumb(el: HTMLCanvasElement, level: LevelDef, parts: Part[], diag?: Diagnosis): void {
    const W = diag ? 312 : 156;
    el.width = W;
    el.height = diag ? 360 : 180;
    const c = el.getContext('2d')!;
    c.scale(W / BOARD_W, W / BOARD_W);
    c.imageSmoothingQuality = 'high';
    // only the panel of the cabinet picture
    const cab = picture('cabinet');
    const u = cab.width / 712;
    c.drawImage(cab, 44 * u, 44 * u, BOARD_W * u, BOARD_H * u, 0, 0, BOARD_W, BOARD_H);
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
      drawPart(c, p.t, p.c, W / BOARD_W, (visualRot(p) * Math.PI) / 12);
      c.restore();
    }
    if (diag) drawDiagnosis(c, level, parts, diag, 1.7);
  }
}
