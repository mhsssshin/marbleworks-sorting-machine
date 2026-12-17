/**
 * Proves and compiles the level set.
 *   npm run levels            solve changed specs on all cores, then merge into levels.json
 *   tsx scripts/gen_levels.ts --shard i n   (internal worker)
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { hashString, Rng } from '../src/core/rng';
import { Machine } from '../src/game/Machine';
import { canPlace, CELL, PARTS } from '../src/game/Parts';
import { budgetOf, LevelDef, pack, Part, parseKey, partKey } from '../src/game/types';
import { CHAPTERS } from './level_specs';

const CACHE = 'scripts/.solved/';
const OUT = 'src/game/data/levels.json';
const BUDGET_MS = Number(process.env.SOLVE_MS ?? 60000);

function allLevels(): LevelDef[] {
  let id = 0;
  return CHAPTERS.flatMap((specs, c) =>
    specs.map((s) => ({ id: ++id, ch: c + 1, ...s, seed: 1000 + id * 37, time: 0, sol: [] as LevelDef['sol'] })),
  );
}
const fileOf = (l: LevelDef): string => {
  const { time: _t, sol: _s, name: _n, ...key } = l;
  return CACHE + l.id + '-' + hashString(JSON.stringify(key)).toString(36) + '.json';
};

interface Eval { cost: number; rate: number; frames: number; lost: [number, number][] }

/** Cost 0 = everything sorted. Misses are graded by how far from the right box they landed. */
function evaluate(l: LevelDef, parts: Part[], limit: number): Eval {
  const m = new Machine(l, parts, { limit: limit || undefined, safe: true });
  const trails = new Map<number, number[]>();
  const lost: [number, number][] = [];
  let cost = 0;
  let n = 0;
  let sorted = 0;
  while (!m.over && m.frame < 60 * 90) {
    m.step();
    if (m.frame % 5 === 0)
      for (const b of m.world.marbles) {
        let t = trails.get(b.id);
        if (!t) trails.set(b.id, (t = []));
        t.push(b.x, b.y);
      }
    for (const e of m.events) {
      if (e.k === 'sorted') {
        n++;
        sorted++;
      } else if (e.k === 'spill') {
        n++;
        let d = 900;
        for (const b of l.bins)
          if (b.c === e.color) {
            const lo = b.x * CELL + 10;
            const hi = (b.x + b.w) * CELL - 10;
            d = Math.min(d, e.x < lo ? lo - e.x : e.x > hi ? e.x - hi : 0);
          }
        const trail = trails.get(e.id) ?? [];
        if (d === 900) {
          // colour nobody wants: get it closer to a prism or a reverse gate
          let near = 600;
          for (const p of parts)
            if (p.t === 'prism' || p.t === 'reverse')
              for (let i = 0; i < trail.length; i += 2)
                near = Math.min(near, Math.abs(trail[i] - p.x * CELL) + Math.abs(trail[i + 1] - p.y * CELL));
          cost += 1 + near / 600;
        } else cost += 0.3 + 0.7 * Math.min(1, d / 420) + (e.y < 600 ? 0.4 : 0);
        for (let i = 0; i < trail.length; i += 2) if (trail[i + 1] > 100 && trail[i + 1] < 600) lost.push([trail[i], trail[i + 1]]);
      }
    }
    m.events.length = 0;
  }
  return { cost: n ? cost / n : 9, rate: n ? sorted / n : 0, frames: m.frame, lost };
}

function randomRot(rng: Rng, p: Part): number {
  const mode = PARTS[p.t].rot;
  if (mode === 'none') return 0;
  if (mode === 'flip') return rng.int(2) * 12;
  if (p.t === 'funnel') return 0;
  if (p.t === 'belt' || p.t === 'fan') return [0, 1, 23, 12, 11, 13, 2, 22, 6, 18][rng.int(10)];
  return (rng.int(9) - 4 + 24) % 24;
}

function solve(l: LevelDef, rng: Rng, deadline: number): { parts: Part[]; e: Eval } | null {
  const max = budgetOf(l) - 1;
  let champion: { parts: Part[]; e: Eval } | null = null;
  const full = l.hoppers.reduce((a, h) => a + h.n, 0);
  const quick = Math.min(full, 26);
  const left = (parts: Part[]): string[] => {
    const inv = { ...l.parts };
    for (const p of parts) inv[partKey(p)]--;
    return Object.keys(inv).filter((k) => inv[k] > 0);
  };
  while (Date.now() < deadline) {
    let cur: Part[] = [];
    let ce = evaluate(l, cur, quick);
    let best = { parts: cur, e: ce };
    const N = 2600;
    for (let i = 0; i < N && Date.now() < deadline; i++) {
      const T = 0.06 * Math.pow(0.02, i / N);
      const next = cur.map((p) => ({ ...p }));
      const near = (): [number, number] => {
        const at = ce.lost.length ? ce.lost[rng.int(ce.lost.length)] : [rng.range(40, 580), rng.range(110, 590)];
        return [Math.round(at[0] / CELL + rng.range(-1.5, 1.5)), Math.round(at[1] / CELL + rng.range(-0.5, 2))];
      };
      const op = rng.next();
      const avail = left(next);
      let touched: Part | null = null;
      if (next.length < max && avail.length && (next.length === 0 || op < 0.18)) {
        const k = parseKey(avail[rng.int(avail.length)]);
        const [x, y] = near();
        touched = { ...k, x, y, r: 0 };
        touched.r = randomRot(rng, touched);
        next.push(touched);
      } else {
        const j = rng.int(next.length);
        touched = next[j];
        if (op < 0.23) {
          next.splice(j, 1);
          touched = null;
        } else if (op < 0.36) {
          [touched.x, touched.y] = near();
          if (rng.next() < 0.5) touched.r = randomRot(rng, touched);
        } else if (op < 0.42 && avail.length) {
          const k = parseKey(avail[rng.int(avail.length)]);
          touched.t = k.t;
          touched.c = k.c;
          touched.r = PARTS[k.t].rot === 'free' ? touched.r : randomRot(rng, touched);
        } else if (op < 0.62) {
          if (PARTS[touched.t].rot === 'free') touched.r = (touched.r + (rng.next() < 0.5 ? 1 : 23)) % 24;
          else touched.r = randomRot(rng, touched);
        } else {
          touched.x += rng.int(3) - 1;
          touched.y += rng.int(3) - 1;
        }
      }
      if (touched && !canPlace(l, next, touched)) continue;
      const e = evaluate(l, next, quick);
      const d = e.cost + next.length * 0.002 - (ce.cost + cur.length * 0.002);
      if (d <= 0 || rng.next() < Math.exp(-d / T)) {
        cur = next;
        ce = e;
        if (e.cost < best.e.cost) best = { parts: cur, e };
        if (e.rate === 1) {
          const f = evaluate(l, cur, 0);
          if (!champion || f.rate > champion.e.rate) champion = { parts: cur, e: f };
          if (f.rate === 1) return champion;
        }
      }
    }
    const f = evaluate(l, best.parts, 0);
    if (!champion || f.rate > champion.e.rate) champion = { parts: best.parts, e: f };
    if (champion.e.rate >= 0.8 && champion.e.rate < 1) {
      // polish on the full pour
      let p: Part[] = champion.parts;
      let pe: Eval = champion.e;
      for (let i = 0; i < 260 && Date.now() < deadline && pe.rate < 1; i++) {
        const next = p.map((q) => ({ ...q }));
        const q = next[rng.int(next.length)];
        if (rng.next() < 0.4 && PARTS[q.t].rot === 'free') q.r = (q.r + (rng.next() < 0.5 ? 1 : 23)) % 24;
        else {
          q.x += rng.int(3) - 1;
          q.y += rng.int(3) - 1;
        }
        if (!canPlace(l, next, q)) continue;
        const e = evaluate(l, next, 0);
        if (e.cost <= pe.cost) {
          p = next;
          pe = e;
        }
      }
      if (pe.rate > champion.e.rate) champion = { parts: p, e: pe };
    }
    if (champion.e.rate >= 0.995) return champion;
  }
  return champion;
}

/** Drop parts the machine does not need. */
function prune(l: LevelDef, r: { parts: Part[]; e: Eval }): { parts: Part[]; e: Eval } {
  for (let i = r.parts.length - 1; i >= 0; i--) {
    const parts = r.parts.filter((_, j) => j !== i);
    const e = evaluate(l, parts, 0);
    if (e.rate >= r.e.rate) r = { parts, e };
  }
  return r;
}

const args = process.argv.slice(2);
if (args[0] === '--shard') {
  const i = Number(args[1]);
  const n = Number(args[2]);
  mkdirSync(CACHE, { recursive: true });
  for (const l of allLevels().filter((x) => !existsSync(fileOf(x))).filter((_, j) => j % n === i)) {
    const t0 = Date.now();
    const rng = new Rng(Number(process.env.SOLVE_SEED ?? 1) * 7919 + l.id);
    const found = solve(l, rng, t0 + BUDGET_MS);
    const r = found && prune(l, found);
    const empty = evaluate(l, [], 0).rate;
    const ok = !!r && r.e.rate >= 0.99;
    console.log(
      `${ok ? 'ok  ' : 'FAIL'} ${l.id} ${l.name} rate=${r?.e.rate.toFixed(3)} parts=${r?.parts.map(partKey).join(',')} ` +
        `(${r?.parts.length}/${budgetOf(l)}) empty=${empty.toFixed(2)} t=${((r?.e.frames ?? 0) / 60).toFixed(0)}s solve=${((Date.now() - t0) / 1000).toFixed(0)}s`,
    );
    if (ok && r) {
      l.sol = r.parts.map(pack);
      l.time = Math.ceil((r.e.frames / 60) * 1.15 + 3);
      writeFileSync(fileOf(l), JSON.stringify({ sol: l.sol, time: l.time }));
    }
  }
} else {
  const n = Math.max(1, cpus().length - 1);
  await Promise.all(
    Array.from({ length: n }, (_, i) =>
      new Promise((res) => {
        const cmd = [process.execPath, 'node_modules/tsx/dist/cli.mjs', 'scripts/gen_levels.ts', '--shard', String(i), String(n)];
        spawn(cmd[0], cmd.slice(1), { stdio: 'inherit' }).on('exit', res);
      }),
    ),
  );
  const levels = allLevels();
  const missing = levels.filter((l) => !existsSync(fileOf(l)));
  if (missing.length) console.log('UNSOLVED: ' + missing.map((l) => l.id).join(' '));
  for (const l of levels) if (existsSync(fileOf(l))) Object.assign(l, JSON.parse(readFileSync(fileOf(l), 'utf8')));
  writeFileSync(OUT, '[\n' + levels.map((l) => JSON.stringify(l)).join(',\n') + '\n]\n');
  console.log(`${levels.length - missing.length}/${levels.length} levels proven`);
}
