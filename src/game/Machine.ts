import { q3, Rng } from '../core/rng';
import { Capsule, COS, SIN } from '../physics/Shapes';
import { BOARD_H, GRAVITY, Marble, MARBLE_R, World } from '../physics/World';
import { BIN_TOP, CELL, FAN_HALF, FAN_REACH, levelColliders, MAGNET_R, partColliders } from './Parts';
import { comboAward } from './Scoring';
import { LevelDef, Part, totalOf } from './types';

/** Reverse gate: red and green swap, blue and yellow swap, purple is untouched. */
export const OPPOSITE = [3, 2, 1, 0, 4];
/** Prism: purple is red + blue, green is yellow + blue. Pure colours pass straight through. */
export const SPLITS: (readonly [number, number] | null)[] = [null, null, null, [2, 1], [0, 1]];

export const HOPPER_Y = 74;
/** frames per marble: 6 marbles per second */
export const BASE_INTERVAL = 10;
const STUCK_FRAMES = 150;
const MAX_AGE = 60 * 22;
export const JAM_FRACTION = 0.4;

export type SimEvent =
  | { k: 'spawn'; hopper: number; x: number; y: number }
  | { k: 'hit'; x: number; y: number; v: number; s: Capsule['kind'] | 'marble'; part: number }
  | { k: 'sorted'; id: number; x: number; y: number; bin: number; color: number; combo: number; award: number }
  | { k: 'spill'; id: number; x: number; y: number; color: number; wrong: boolean; lostCombo: number }
  | { k: 'rescue'; x: number; y: number; color: number }
  | { k: 'split'; part: number; dir: number }
  | { k: 'convert'; part: number; x: number; y: number; color: number }
  | { k: 'prism'; part: number; x: number; y: number }
  | { k: 'save' }
  | { k: 'end'; jam: boolean };

export interface MachineOptions {
  /** multiplies the pour interval (1.1 = 10% slower) */
  slow?: number;
  /** spilled marbles returned for free (Marble Magnet upgrade) */
  rescues?: number;
  /** endless attract mode: never ends, never jams */
  demo?: boolean;
  /** tutorial: never jams */
  safe?: boolean;
  /** only pour the first n marbles (quick previews for the level solver) */
  limit?: number;
  /** record marble routes, for the failure picture (no effect on the simulation) */
  trace?: boolean;
}

/** One lost marble: what it was, where it ended up and what it touched last. */
export interface Spill {
  origin: number;
  hopper: number;
  x: number;
  y: number;
  color: number;
  /** box it fell into, -1 for the floor */
  bin: number;
  /** last part touched, -1 for none */
  part: number;
  stuck: boolean;
  path?: number[];
}

/** One pour of one level: pure, deterministic, no DOM. Same inputs, same result. */
export class Machine {
  readonly total: number;
  readonly world: World;
  parts: Part[];
  queues: number[][] = [];
  binCount: number[];
  sorted = 0;
  spilled = 0;
  combo = 0;
  bestCombo = 0;
  comboBonus = 0;
  bumps = 0;
  frame = 0;
  over = false;
  jammed = false;
  events: SimEvent[] = [];
  /** next output side of each splitter: -1 left, 1 right */
  parity: number[];
  spills: Spill[] = [];
  /** route of the first sorted marble of each box */
  goodPaths: (number[] | undefined)[] = [];
  private trails = new Map<number, number[]>();
  private rng: Rng;
  private nextId = 0;
  private turn = 0;
  private cooldown = 20;
  private readonly interval: number;
  private rescues: number;
  private saveArm = -1;
  private repoured = false;

  constructor(readonly level: LevelDef, parts: readonly Part[], readonly opt: MachineOptions = {}) {
    this.parts = parts.map((p) => ({ ...p }));
    this.total = totalOf(level);
    this.rng = new Rng(level.seed);
    this.interval = Math.round(BASE_INTERVAL * (opt.slow ?? 1));
    this.rescues = opt.rescues ?? 0;
    this.binCount = level.bins.map(() => 0);
    const order = new Rng(level.seed ^ 0x5bd1e995);
    for (const h of level.hoppers) {
      const q: number[] = [];
      for (let i = 0; i < h.n; i++) q.push(Number(h.pat[i % h.pat.length]));
      if (h.mix) order.shuffle(q);
      this.queues.push(opt.limit ? q.slice(0, Math.ceil(opt.limit / level.hoppers.length)) : q);
    }
    this.world = new World({
      field: (m, dt) => this.field(m, dt),
      sense: (m) => this.sense(m),
      contact: (m, c, v) => {
        if (c.part >= 0) m.part = c.part;
        if (c.kind === 'bumper') this.bumps++;
        if (v > 60) this.events.push({ k: 'hit', x: m.x, y: m.y, v, s: c.kind, part: c.part });
      },
      click: (x, y, v) => this.events.push({ k: 'hit', x, y, v, s: 'marble', part: -1 }),
    });
    this.parity = this.parts.map((p) => (p.r === 0 ? -1 : 1));
    this.rebuild();
  }

  get elapsed(): number {
    return this.frame / 60;
  }
  get remaining(): number {
    let n = 0;
    for (const q of this.queues) n += q.length;
    return n;
  }

  private rebuild(): void {
    const list = levelColliders(this.level);
    this.parts.forEach((p, i) => list.push(...partColliders(p, i)));
    this.world.setStatics(list);
  }

  /** Nudge a part while marbles are running. */
  tinker(index: number, next: Part): void {
    if (next.t === 'splitter' && this.parts[index].r !== next.r) this.parity[index] = -this.parity[index];
    this.parts[index] = { ...next };
    this.rebuild();
    this.saveArm = 0;
  }

  /** CLEAN SLATE: sweep the floor and pour every spilled marble again. */
  repour(): void {
    for (const s of this.spills) this.queues[s.hopper].push(s.origin);
    this.repoured = true;
    this.spills = [];
    this.trails.clear();
    this.spilled = 0;
    this.combo = 0;
    this.over = false;
    this.jammed = false;
    this.cooldown = 40;
  }

  step(): void {
    if (this.over) return;
    this.frame++;
    if (--this.cooldown <= 0) this.spawn();
    this.world.step();
    if (this.opt.trace && this.frame % 4 === 0) for (const m of this.world.marbles) if (m.alive) this.track(m);
    for (const m of this.world.marbles) this.judge(m);
    if (this.opt.demo) return;
    if (!this.opt.safe && this.spilled > this.total * JAM_FRACTION) {
      this.jammed = true;
      this.finish();
    } else if (this.remaining === 0 && !this.world.marbles.some((m) => m.alive)) this.finish();
  }

  private track(m: Marble): void {
    let t = this.trails.get(m.id);
    if (!t) this.trails.set(m.id, (t = []));
    t.push(Math.round(m.x), Math.round(m.y));
  }

  private finish(): void {
    this.over = true;
    this.events.push({ k: 'end', jam: this.jammed });
  }

  private spawn(): void {
    this.cooldown = this.interval;
    const n = this.queues.length;
    for (let i = 0; i < n; i++) {
      const h = (this.turn + i) % n;
      const q = this.queues[h];
      const color = q.shift();
      if (color === undefined) continue;
      if (this.opt.demo) q.push(color);
      this.turn = h + 1;
      const x = q3(this.level.hoppers[h].x * CELL + this.rng.range(-2.5, 2.5));
      this.addMarble(x, HOPPER_Y, q3(this.rng.range(-4, 4)), 70, color, color, h);
      this.events.push({ k: 'spawn', hopper: h, x, y: HOPPER_Y });
      return;
    }
  }

  private addMarble(x: number, y: number, vx: number, vy: number, color: number, origin: number, hopper: number): Marble {
    const m: Marble = {
      id: this.nextId++, x, y, vx, vy, px: x, py: y, color, origin, hopper,
      alive: true, still: 0, age: 0, sensor: -1, roll: 0,
    };
    this.world.marbles.push(m);
    return m;
  }

  private field(m: Marble, dt: number): void {
    for (const p of this.parts) {
      if (p.t === 'magnet') {
        const dx = p.x * CELL - m.x;
        const dy = p.y * CELL - m.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > MAGNET_R * MAGNET_R || d2 < 1) continue;
        const d = Math.sqrt(d2);
        // the vertical pull stays below gravity, so nothing hangs in mid-air for ever
        const a = (1400 * (1 - d / MAGNET_R) + 400) * dt;
        m.vx += (dx / d) * a - m.vx * 1.6 * dt;
        m.vy += (dy / d) * a * 0.45;
      } else if (p.t === 'fan') {
        const ux = SIN[p.r];
        const uy = -COS[p.r];
        const dx = m.x - p.x * CELL;
        const dy = m.y - p.y * CELL;
        const along = dx * ux + dy * uy;
        const across = dy * ux - dx * uy;
        if (along < -8 || along > FAN_REACH || across > FAN_HALF || across < -FAN_HALF) continue;
        const a = (GRAVITY + 380) * (1 - 0.45 * (along / FAN_REACH)) * dt;
        m.vx += ux * a;
        m.vy += uy * a;
      }
    }
  }

  private sense(m: Marble): void {
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      const dx = m.x - p.x * CELL;
      const dy = m.y - p.y * CELL;
      if (p.t === 'splitter') {
        if (m.sensor === i) {
          if (dx * dx + dy * dy > 60 * 60) m.sensor = -1;
          continue;
        }
        if (dy < -40 || dy > 4 || dx > 24 || dx < -24) continue;
        const dir = this.parity[i];
        this.parity[i] = -dir;
        m.sensor = i;
        m.part = i;
        if (dx * dir < 9) m.x = p.x * CELL + dir * 9;
        if (dy > -26) m.y = p.y * CELL - 26;
        m.vx = dir * 120;
        if (m.vy > 90) m.vy = 90;
        this.events.push({ k: 'split', part: i, dir });
      } else if (p.t === 'funnel') {
        const ax = dx * COS[p.r] + dy * SIN[p.r];
        const ay = -dx * SIN[p.r] + dy * COS[p.r];
        if (ay > 4 && ay < 34 && ax > -15 && ax < 15) {
          // the throat meters the flow: sideways motion dies, speed is capped
          m.vx *= 0.8;
          if (m.vy > 190) m.vy = 190;
        }
      } else if (p.t === 'prism') {
        const d2 = dx * dx + dy * dy;
        if (d2 > 20 * 20) {
          if (m.sensor === i && d2 > 34 * 34) m.sensor = -1;
          continue;
        }
        if (m.sensor === i) continue;
        m.sensor = i;
        m.part = i;
        const s = SPLITS[m.color];
        if (!s) continue;
        const side = p.r === 0 ? -1 : 1;
        m.color = s[0];
        m.vx = side * 130;
        if (m.vy > 140) m.vy = 140;
        m.x = p.x * CELL + side * 10;
        const b = this.addMarble(p.x * CELL - side * 10, m.y, -side * 130, m.vy, s[1], m.origin, m.hopper);
        b.sensor = i;
        b.part = i;
        this.events.push({ k: 'prism', part: i, x: p.x * CELL, y: p.y * CELL });
      } else if (p.t === 'reverse') {
        const ax = dx * COS[p.r] + dy * SIN[p.r];
        const ay = -dx * SIN[p.r] + dy * COS[p.r];
        const inside = ax > -34 && ax < 34 && ay > -MARBLE_R && ay < MARBLE_R;
        if (m.sensor === i) {
          if (!inside) m.sensor = -1;
        } else if (inside) {
          m.sensor = i;
          m.part = i;
          if (OPPOSITE[m.color] !== m.color) {
            m.color = OPPOSITE[m.color];
            this.events.push({ k: 'convert', part: i, x: m.x, y: m.y, color: m.color });
          }
        }
      }
    }
  }

  private judge(m: Marble): void {
    if (m.y > BIN_TOP + 34) {
      const gx = m.x / CELL;
      const i = this.level.bins.findIndex((b) => gx > b.x && gx < b.x + b.w);
      if (i >= 0) {
        const b = this.level.bins[i];
        m.alive = false;
        if (b.c === m.color && (this.binCount[i] < b.n || this.opt.demo)) this.score(m, i);
        // re-poured compound marbles bring a twin whose box may already be full: that is not a spill
        else if (!(this.repoured && b.c === m.color)) this.spill(m, true, i);
        return;
      }
      if (m.y > BOARD_H - MARBLE_R - 4) {
        m.alive = false;
        this.spill(m, false);
        return;
      }
    }
    if (m.still > STUCK_FRAMES || m.age > MAX_AGE) {
      m.alive = false;
      this.spill(m, false, -1, true);
    }
  }

  private score(m: Marble, bin: number): void {
    this.binCount[bin]++;
    this.sorted++;
    if (this.opt.trace) {
      this.track(m);
      this.goodPaths[bin] ??= this.trails.get(m.id);
      this.trails.delete(m.id);
    }
    this.combo++;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    const award = comboAward(this.combo);
    this.comboBonus += award;
    this.events.push({ k: 'sorted', id: m.id, x: m.x, y: m.y, bin, color: m.color, combo: this.combo, award });
    if (this.saveArm >= 0 && ++this.saveArm >= 5) {
      this.saveArm = -1;
      this.events.push({ k: 'save' });
    }
  }

  private spill(m: Marble, wrong: boolean, bin = -1, stuck = false): void {
    if (this.rescues > 0 && !this.opt.demo) {
      const i = this.level.bins.findIndex((b, k) => b.c === m.color && this.binCount[k] < b.n);
      if (i >= 0) {
        this.rescues--;
        this.binCount[i]++;
        this.sorted++;
        this.events.push({ k: 'rescue', x: m.x, y: m.y, color: m.color });
        return;
      }
    }
    this.events.push({ k: 'spill', id: m.id, x: m.x, y: m.y, color: m.color, wrong, lostCombo: this.combo });
    this.combo = 0;
    if (this.saveArm > 0) this.saveArm = 0;
    if (this.opt.demo) return;
    this.spilled++;
    if (this.opt.trace) this.track(m);
    this.spills.push({ origin: m.origin, hopper: m.hopper, x: m.x, y: m.y, color: m.color, bin, part: m.part ?? -1, stuck, path: this.trails.get(m.id) });
    this.trails.delete(m.id);
  }

  /** Run to the end without rendering. */
  runToEnd(maxFrames = 60 * 180): this {
    while (!this.over && this.frame < maxFrames) {
      this.step();
      this.events.length = 0;
    }
    return this;
  }
}
