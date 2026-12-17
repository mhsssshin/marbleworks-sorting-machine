import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/rng';
import { LEVELS } from '../../src/game/Levels';
import { Machine, OPPOSITE, SPLITS } from '../../src/game/Machine';
import { LevelDef, Part, unpack } from '../../src/game/types';
import { MARBLE_R, MAX_SPEED } from '../../src/physics/World';

const run = (l: LevelDef, parts: Part[], frames: number): string => {
  const m = new Machine(l, parts);
  let log = '';
  for (let i = 0; i < frames && !m.over; i++) {
    m.step();
    if (i % 30 === 0) log += m.world.marbles.map((b) => `${b.id}:${b.x}:${b.y}:${b.vx}`).join('|') + ';';
  }
  return log + m.binCount.join(',') + '/' + m.spilled;
};
const base = (o: Partial<LevelDef>): LevelDef => ({
  id: 9, ch: 1, name: 't', hoppers: [{ x: 13, n: 10, pat: '0' }], bins: [{ x: 10, w: 6, c: 0, n: 10 }], walls: [], parts: { ramp: 9 }, seed: 7, time: 30, sol: [], ...o,
});

describe('deterministic physics', () => {
  it('replays bit for bit from the same seed', () => {
    for (const id of [8, 20, 36, 47, 68, 79]) {
      const l = LEVELS[id - 1];
      expect(run(l, l.sol.map(unpack), 1500)).toBe(run(l, l.sol.map(unpack), 1500));
    }
  });

  it('gives the same result at 30, 60, 120 and 144 Hz', () => {
    const l = LEVELS[52];
    const results = [30, 60, 120, 144].map((hz) => {
      const m = new Machine(l, l.sol.map(unpack));
      let acc = 0;
      while (!m.over) {
        acc += 1 / hz;
        while (acc >= 1 / 60 && !m.over) {
          acc -= 1 / 60;
          m.step();
        }
      }
      return `${m.frame} ${m.binCount} ${m.comboBonus}`;
    });
    expect(new Set(results).size).toBe(1);
  });

  it('spawns on a 1/1000 grid', () => {
    const m = new Machine(LEVELS[35], []);
    for (let i = 0; i < 400; i++) {
      m.step();
      for (const e of m.events) if (e.k === 'spawn') expect(Math.abs(e.x * 1000 - Math.round(e.x * 1000))).toBeLessThan(1e-6);
      m.events.length = 0;
    }
  });

  it('never leaves the board or breaks the speed limit, whatever is placed', () => {
    const rng = new Rng(3);
    const types = ['ramp', 'bumper', 'tramp', 'fan', 'belt', 'magnet', 'splitter', 'prism'] as const;
    for (let k = 0; k < 12; k++) {
      const parts = types.map((t): Part => ({ t, c: -1, x: 2 + rng.int(22), y: 5 + rng.int(18), r: t === 'splitter' || t === 'prism' ? 0 : rng.int(24) }));
      const m = new Machine(LEVELS[78], parts, { safe: true });
      while (!m.over && m.frame < 4000) {
        m.step();
        for (const b of m.world.marbles) {
          expect(Number.isFinite(b.x + b.y)).toBe(true);
          expect(b.x).toBeGreaterThan(0);
          expect(b.x).toBeLessThan(624);
          expect(Math.hypot(b.vx, b.vy)).toBeLessThan(MAX_SPEED * 1.2);
        }
        m.events.length = 0;
      }
      expect(m.over).toBe(true);
    }
  });

  it('does not tunnel through a ramp at full speed', () => {
    const l = base({ bins: [{ x: 1, w: 24, c: 0, n: 10 }] });
    const m = new Machine(l, [{ t: 'ramp', c: -1, x: 13, y: 20, r: 0 }], { safe: true });
    for (let i = 0; i < 100; i++) {
      m.step();
      for (const b of m.world.marbles) {
        if (b.y < 300) b.vy = MAX_SPEED;
        if (Math.abs(b.x - 312) < 30) expect(b.y).toBeLessThan(480 + MARBLE_R);
      }
    }
  });

  it('simulates a full 200 marble pour well inside the frame budget', () => {
    const l = LEVELS[79];
    const t0 = performance.now();
    const m = new Machine(l, l.sol.map(unpack)).runToEnd();
    expect((performance.now() - t0) / m.frame).toBeLessThan(4);
  });
});

describe('parts', () => {
  it('gate passes its own colour only', () => {
    const l = base({ hoppers: [{ x: 8, n: 20, pat: '01' }], bins: [{ x: 5, w: 6, c: 0, n: 10 }, { x: 11, w: 14, c: 1, n: 10 }] });
    const m = new Machine(l, [{ t: 'gate', c: 0, x: 8, y: 14, r: 2 }]).runToEnd();
    expect(m.binCount).toEqual([10, 10]);
  });
  it('splitter alternates, and flipping it swaps the sides', () => {
    const bins = [{ x: 1, w: 12, c: 0, n: 10 }, { x: 13, w: 12, c: 1, n: 10 }];
    const l = base({ hoppers: [{ x: 13, n: 20, pat: '01' }], bins });
    expect(new Machine(l, [{ t: 'splitter', c: -1, x: 13, y: 12, r: 0 }]).runToEnd().sorted).toBe(20);
    expect(new Machine(l, [{ t: 'splitter', c: -1, x: 13, y: 12, r: 12 }], { safe: true }).runToEnd().sorted).toBe(0);
  });
  it('prism splits purple and green, and leaves pure colours alone', () => {
    expect(SPLITS[4]).toEqual([0, 1]);
    expect(SPLITS[3]).toEqual([2, 1]);
    const prism: Part = { t: 'prism', c: -1, x: 13, y: 10, r: 0 };
    const bins = [{ x: 1, w: 12, c: 0, n: 10 }, { x: 13, w: 12, c: 1, n: 10 }];
    expect(new Machine(base({ hoppers: [{ x: 13, n: 10, pat: '4' }], bins }), [prism]).runToEnd().sorted).toBe(20);
    expect(new Machine(base({}), [prism]).runToEnd().sorted).toBe(10);
  });
  it('reverse gate swaps to the opposite colour exactly once', () => {
    for (let c = 0; c < 5; c++) expect(OPPOSITE[OPPOSITE[c]]).toBe(c);
    const l = base({ bins: [{ x: 10, w: 6, c: 3, n: 10 }] });
    expect(new Machine(l, [{ t: 'reverse', c: -1, x: 13, y: 12, r: 0 }]).runToEnd().sorted).toBe(10);
  });
  it('belt, fan, trampoline, bumper and magnet all move marbles off their line', () => {
    const l = base({ bins: [{ x: 11, w: 4, c: 0, n: 10 }] });
    expect(new Machine(l, []).runToEnd().sorted).toBe(10);
    for (const p of [['belt', 13, 12, 0], ['fan', 10, 5, 6], ['tramp', 13, 12, 2], ['bumper', 12.8, 12, 0], ['magnet', 15, 7, 0]] as const) {
      const m = new Machine(l, [{ t: p[0], c: -1, x: p[1], y: p[2], r: p[3] }], { safe: true }).runToEnd();
      expect(m.sorted, p[0]).toBeLessThan(10);
    }
  });
});

describe('run rules', () => {
  it('jams above 40 % spilled and ends early', () => {
    const m = new Machine(base({ bins: [{ x: 1, w: 4, c: 0, n: 10 }] }), []).runToEnd();
    expect(m.jammed).toBe(true);
    expect(m.spilled).toBe(5);
  });
  it('clean slate re-pours exactly the spilled marbles', () => {
    const l = base({ hoppers: [{ x: 13, n: 20, pat: '0001' }], bins: [{ x: 10, w: 6, c: 0, n: 15 }, { x: 20, w: 4, c: 1, n: 5 }] });
    const m = new Machine(l, []).runToEnd();
    expect([m.sorted, m.spilled, m.over]).toEqual([15, 5, true]);
    m.repour();
    expect(m.remaining).toBe(5);
    m.runToEnd();
    expect([m.sorted, m.spilled, m.over]).toEqual([15, 5, true]);
  });
  it('marble magnet upgrade rescues a limited number', () => {
    const l = base({ bins: [{ x: 1, w: 4, c: 0, n: 10 }] });
    expect(new Machine(l, [], { rescues: 3, safe: true }).runToEnd().sorted).toBe(3);
  });
  it('a tinker followed by five sorted marbles is a save', () => {
    const l = base({ hoppers: [{ x: 13, n: 30, pat: '0' }], bins: [{ x: 14, w: 10, c: 0, n: 30 }] });
    const m = new Machine(l, [{ t: 'ramp', c: -1, x: 13, y: 12, r: 22 }]);
    let saves = 0;
    while (!m.over) {
      m.step();
      if (m.frame === 130) m.tinker(0, { t: 'ramp', c: -1, x: 13, y: 12, r: 2 });
      saves += m.events.filter((e) => e.k === 'save').length;
      m.events.length = 0;
    }
    expect(saves).toBe(1);
    expect(m.jammed).toBe(false);
  });
});
