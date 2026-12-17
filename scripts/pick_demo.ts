/** Copies the best machine found by gen_demo.ts into src/game/demo.ts. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Machine } from '../src/game/Machine';
import { LevelDef, unpack } from '../src/game/types';

let best: { rate: number; level: LevelDef } | null = null;
for (const f of readdirSync('scripts/.solved').filter((n) => n.startsWith('demo-'))) {
  const level = JSON.parse(readFileSync('scripts/.solved/' + f, 'utf8')) as LevelDef;
  const m = new Machine(level, level.sol.map(unpack), { safe: true, slow: 0.7 }).runToEnd();
  if (!best || m.sorted / m.total > best.rate) best = { rate: m.sorted / m.total, level };
}
if (!best) throw new Error('run gen_demo.ts first');
console.log('demo sorts', best.rate);
writeFileSync(
  'src/game/demo.ts',
  `import { LevelDef } from './types';\n\n/** Attract-mode machine behind the title (found by scripts/gen_demo.ts): pours for ever, middle kept clear for BUILD. */\nexport const DEMO = ${JSON.stringify(best.level)} as unknown as LevelDef;\n`,
);
