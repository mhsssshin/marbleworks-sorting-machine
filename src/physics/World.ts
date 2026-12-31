import { Capsule, closest, closestOnSegment } from './Shapes';

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;
export const SUBSTEPS = 2;
export const GRAVITY = 900;
export const MARBLE_R = 9;
export const RESTITUTION = 0.32;
export const AIR_DRAG = 0.0008;
export const MAX_SPEED = 1400;
export const HASH_CELL = 48;
export const BOARD_W = 624;
export const BOARD_H = 720;
export const BELT_SPEED = 220;

const COLS = Math.ceil(BOARD_W / HASH_CELL);
const ROWS = Math.ceil(BOARD_H / HASH_CELL);
const SUB_DT = FIXED_DT / SUBSTEPS;

const clampi = (v: number, hi: number): number => (v < 0 ? 0 : v > hi ? hi : v);
const cellX = (x: number): number => clampi(Math.floor(x / HASH_CELL), COLS - 1);
const cellY = (y: number): number => clampi(Math.floor(y / HASH_CELL), ROWS - 1);

export interface Marble {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** position at the previous fixed step, for render interpolation */
  px: number;
  py: number;
  color: number;
  /** colour it left the hopper with (gates may change `color`) */
  origin: number;
  hopper: number;
  alive: boolean;
  still: number;
  age: number;
  /** last sensor part that already acted on this marble */
  sensor: number;
  roll: number;
  /** last part this marble touched, for the failure picture */
  part?: number;
}

export interface WorldHooks {
  /** per substep, before integration */
  field(m: Marble, dt: number): void;
  /** per substep, after integration and before solid contacts */
  sense(m: Marble): void;
  contact(m: Marble, c: Capsule, impact: number): void;
  click(x: number, y: number, impact: number): void;
}

/** Deterministic circle world: fixed step, two substeps, spatial hash broadphase. */
export class World {
  marbles: Marble[] = [];
  private statics: Capsule[] = [];
  private staticCells: number[][] = [];
  private heads = new Int32Array(COLS * ROWS);
  private nexts = new Int32Array(256);

  constructor(private hooks: WorldHooks) {
    for (let i = 0; i < COLS * ROWS; i++) this.staticCells.push([]);
  }

  setStatics(list: Capsule[]): void {
    this.statics = list;
    for (const c of this.staticCells) c.length = 0;
    const pad = MARBLE_R + 2;
    list.forEach((c, i) => {
      const x0 = cellX(Math.min(c.ax, c.bx) - c.hw - pad);
      const x1 = cellX(Math.max(c.ax, c.bx) + c.hw + pad);
      const y0 = cellY(Math.min(c.ay, c.by) - c.hw - pad);
      const y1 = cellY(Math.max(c.ay, c.by) + c.hw + pad);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.staticCells[y * COLS + x].push(i);
    });
  }

  step(): void {
    for (const m of this.marbles) {
      m.px = m.x;
      m.py = m.y;
    }
    for (let s = 0; s < SUBSTEPS; s++) this.substep(SUB_DT);
    let w = 0;
    for (const m of this.marbles) {
      m.roll += (m.x - m.px) / MARBLE_R;
      m.age++;
      m.still = m.vx * m.vx + m.vy * m.vy < 170 ? m.still + 1 : 0;
      if (m.alive) this.marbles[w++] = m;
    }
    this.marbles.length = w;
  }

  private substep(dt: number): void {
    const ms = this.marbles;
    // sensors may append marbles (prism); those join the next substep
    const n = ms.length;
    for (let i = 0; i < n; i++) {
      const m = ms[i];
      if (!m.alive) continue;
      m.vy += GRAVITY * dt;
      this.hooks.field(m, dt);
      m.vx *= 1 - AIR_DRAG;
      m.vy *= 1 - AIR_DRAG;
      const sp2 = m.vx * m.vx + m.vy * m.vy;
      if (sp2 > MAX_SPEED * MAX_SPEED) {
        const k = MAX_SPEED / Math.sqrt(sp2);
        m.vx *= k;
        m.vy *= k;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      this.hooks.sense(m);
    }
    this.collideMarbles();
    for (let i = 0; i < n; i++) if (ms[i].alive) this.collideStatics(ms[i]);
  }

  private collideStatics(m: Marble): void {
    if (m.x < MARBLE_R) {
      m.x = MARBLE_R;
      if (m.vx < 0) m.vx = -m.vx * RESTITUTION;
    } else if (m.x > BOARD_W - MARBLE_R) {
      m.x = BOARD_W - MARBLE_R;
      if (m.vx > 0) m.vx = -m.vx * RESTITUTION;
    }
    if (m.y < MARBLE_R) {
      m.y = MARBLE_R;
      if (m.vy < 0) m.vy = 0;
    }
    const cell = this.staticCells[cellY(m.y) * COLS + cellX(m.x)];
    for (let k = 0; k < cell.length; k++) {
      const c = this.statics[cell[k]];
      if (c.kind === 'gate' && c.color === m.color) continue;
      closestOnSegment(c, m.x, m.y);
      const dx = m.x - closest.x;
      const dy = m.y - closest.y;
      const rr = MARBLE_R + c.hw;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2);
      let nx = 0;
      let ny = -1;
      if (d > 1e-6) {
        nx = dx / d;
        ny = dy / d;
      }
      m.x += nx * (rr - d);
      m.y += ny * (rr - d);
      const vn = m.vx * nx + m.vy * ny;
      const tx = -ny;
      const ty = nx;
      let vt = m.vx * tx + m.vy * ty;
      let out = vn;
      if (vn < 0) {
        const impact = -vn;
        out = impact > 40 ? impact * c.e : 0;
        if (c.kind === 'tramp') {
          if (impact > 50) {
            out = impact * 1.6;
            if (out < 360) out = 360;
            else if (out > 540) out = 540;
          }
        } else if (c.kind === 'bumper') {
          out = Math.max(impact * 0.9 * 1.2, 190);
        }
        if (c.kind !== 'belt') {
          const loss = c.mu * (impact + out);
          if (vt > loss) vt -= loss;
          else if (vt < -loss) vt += loss;
          else vt = 0;
        }
        this.hooks.contact(m, c, impact);
      }
      if (c.kind === 'belt') {
        // the surface drags the marble along a -> b whichever side it touches
        const along = (c.bx - c.ax) * tx + (c.by - c.ay) * ty > 0 ? BELT_SPEED : -BELT_SPEED;
        vt += (along - vt) * 0.16;
      }
      m.vx = nx * out + tx * vt;
      m.vy = ny * out + ty * vt;
    }
  }

  private collideMarbles(): void {
    const ms = this.marbles;
    const n = ms.length;
    if (n < 2) return;
    if (this.nexts.length < n) this.nexts = new Int32Array(n * 2);
    this.heads.fill(-1);
    for (let i = 0; i < n; i++) {
      if (!ms[i].alive) continue;
      const cx = cellX(ms[i].x);
      const cy = cellY(ms[i].y);
      // compare against marbles already hashed, in the 3x3 neighbourhood
      for (let y = cy > 0 ? cy - 1 : 0; y <= cy + 1 && y < ROWS; y++) {
        for (let x = cx > 0 ? cx - 1 : 0; x <= cx + 1 && x < COLS; x++) {
          for (let j = this.heads[y * COLS + x]; j >= 0; j = this.nexts[j]) this.pair(ms[j], ms[i]);
        }
      }
      const h = cy * COLS + cx;
      this.nexts[i] = this.heads[h];
      this.heads[h] = i;
    }
  }

  private pair(a: Marble, b: Marble): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const rr = MARBLE_R * 2;
    const d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) return;
    const d = Math.sqrt(d2);
    const nx = d > 1e-6 ? dx / d : 1;
    const ny = d > 1e-6 ? dy / d : 0;
    const push = (rr - d) * 0.5;
    a.x -= nx * push;
    a.y -= ny * push;
    b.x += nx * push;
    b.y += ny * push;
    const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rel >= 0) return;
    const j = -rel * (rel < -40 ? 1 + RESTITUTION : 1) * 0.5;
    a.vx -= nx * j;
    a.vy -= ny * j;
    b.vx += nx * j;
    b.vy += ny * j;
    if (rel < -90) this.hooks.click((a.x + b.x) / 2, (a.y + b.y) / 2, -rel);
  }
}
