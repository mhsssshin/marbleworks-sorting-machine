/** Searches for the title-screen machine: every part gets used, and the middle stays clear for the BUILD button. */
import { writeFileSync } from 'node:fs';
import { Rng } from '../src/core/rng';
import { Machine } from '../src/game/Machine';
import { canPlace, CELL, footprint, PARTS } from '../src/game/Parts';
import { LevelDef, pack, Part, PartType } from '../src/game/types';

const level: LevelDef = {
  id: -1, ch: 0, name: 'Demo', seed: 77, time: 60, sol: [], walls: [], parts: {},
  hoppers: [{ x: 5, n: 60, pat: '01', mix: true }, { x: 21, n: 60, pat: '23', mix: true }],
  bins: [{ x: 1, w: 5, c: 0, n: 30 }, { x: 7, w: 5, c: 1, n: 30 }, { x: 14, w: 5, c: 2, n: 30 }, { x: 20, w: 5, c: 3, n: 30 }],
};
const KIT: [PartType, number][] = [['gate', 0], ['belt', -1], ['bumper', -1], ['ramp', -1], ['funnel', -1], ['gate', 2], ['tramp', -1], ['chute', -1], ['fan', -1], ['ramp', -1], ['magnet', -1]];
const clear = (p: Part): boolean => footprint(p).every(([x, y]) => x < 168 || x > 456 || y < 262 || y > 440);
const ok = (ps: Part[], p: Part): boolean => clear(p) && canPlace(level, ps, p);

function cost(parts: Part[], limit: number): { c: number; rate: number; used: number } {
  const m = new Machine(level, parts, { limit, safe: true, slow: 0.7 });
  const used = new Set<number>();
  let c = 0;
  let n = 0;
  let good = 0;
  while (!m.over && m.frame < 3000) {
    m.step();
    for (const e of m.events) {
      if (e.k === 'hit' && e.part >= 0) used.add(e.part);
      else if (e.k === 'sorted') { n++; good++; }
      else if (e.k === 'spill') {
        n++;
        const b = level.bins.find((q) => q.c === e.color)!;
        c += 0.3 + 0.7 * Math.min(1, Math.abs(e.x - (b.x + b.w / 2) * CELL) / 400);
      }
    }
    m.events.length = 0;
    if (m.frame % 4 === 0)
      for (const b of m.world.marbles)
        parts.forEach((p, i) => {
          if (PARTS[p.t].rot !== 'none' && p.t !== 'fan') return;
          if ((b.x - p.x * CELL) ** 2 + (b.y - p.y * CELL) ** 2 < 65 ** 2) used.add(i);
        });
  }
  const missing = parts.length - used.size;
  return { c: c / n + missing * 0.06, rate: good / n, used: used.size };
}

const rng = new Rng(Number(process.argv[2] ?? 1));
const end = Date.now() + Number(process.argv[3] ?? 150) * 1000;
let champ: { c: number; rate: number; used: number; parts: Part[] } | null = null;
while (Date.now() < end) {
  let cur: Part[] = [];
  for (const [t, c] of KIT)
    for (let k = 0; k < 400; k++) {
      const p: Part = { t, c, x: 1 + rng.int(25), y: 5 + rng.int(19), r: t === 'fan' || t === 'funnel' || PARTS[t].rot === 'none' ? 0 : (rng.int(7) - 3 + 24) % 24 };
      if (ok(cur, p)) { cur.push(p); break; }
    }
  let cc = cost(cur, 24);
  for (let i = 0; i < 5000 && Date.now() < end; i++) {
    const T = 0.05 * Math.pow(0.02, i / 5000);
    const next = cur.map((p) => ({ ...p }));
    const p = next[rng.int(next.length)];
    const op = rng.next();
    if (op < 0.12) { p.x = 1 + rng.int(25); p.y = 5 + rng.int(19); }
    else if (op < 0.35 && PARTS[p.t].rot === 'free' && p.t !== 'funnel') p.r = (p.r + (rng.next() < 0.5 ? 1 : 23)) % 24;
    else { p.x += rng.int(3) - 1; p.y += rng.int(3) - 1; }
    if (!ok(next, p)) continue;
    const e = cost(next, 24);
    if (e.c <= cc.c || rng.next() < Math.exp((cc.c - e.c) / T)) { cur = next; cc = e; }
  }
  const f = cost(cur, 0);
  if (!champ || f.c < champ.c) { champ = { ...f, parts: cur }; }
  if (champ.rate === 1 && champ.used === KIT.length) break;
}
console.log(champ!.c.toFixed(3), 'rate', champ!.rate, 'used', champ!.used, '/', KIT.length);
level.sol = champ!.parts.map(pack);
writeFileSync(`scripts/.solved/demo-${process.argv[2] ?? 1}.json`, JSON.stringify(level));
