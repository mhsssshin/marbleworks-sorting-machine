import { SaveData } from '../core/Save';
import { PARTS } from './Parts';
import { LevelDef, parseKey } from './types';

export type UpgradeId = 'hopper' | 'tinker' | 'locker' | 'magnet' | 'slow' | 'rack';

const geo = (base: number, k: number, n: number): number[] => Array.from({ length: n }, (_, i) => Math.round(base * k ** i));

/** Cost of each level; the array length is the maximum level. */
export const UPGRADES: Record<UpgradeId, number[]> = {
  hopper: geo(120, 1.6, 5),
  tinker: [200, 600, 1400, 3000],
  locker: geo(180, 1.55, 6),
  magnet: [350, 900, 2000],
  slow: [400, 1000, 2400],
  rack: [250, 700, 1600],
};
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

export const lvl = (s: SaveData, id: UpgradeId): number => Math.min(s.upgrades[id] ?? 0, UPGRADES[id].length);
export const nextCost = (s: SaveData, id: UpgradeId): number | null => UPGRADES[id][lvl(s, id)] ?? null;

export function buy(s: SaveData, id: UpgradeId): boolean {
  const cost = nextCost(s, id);
  if (cost === null || s.coins < cost) return false;
  s.coins -= cost;
  s.upgrades[id] = lvl(s, id) + 1;
  return true;
}

export const tinkerCharges = (s: SaveData): number => 2 + lvl(s, 'tinker');
export const pourSlow = (s: SaveData): number => 1 + lvl(s, 'hopper') * 0.1;
export const gallerySlots = (s: SaveData): number => [1, 3, 6, 10][lvl(s, 'rack')];
export const slowSeconds = (s: SaveData): number => [0, 3, 4, 5][lvl(s, 'slow')];
export const SLOW_COOLDOWN = 45;

/**
 * Extra parts from the locker, alternating useful types. A locker part only
 * reaches the tray when this level actually uses that part (it is in the
 * level's inventory and already unlocked); otherwise it arrives as a ramp
 * (or the level's first part), so the +1 is kept without offering a funnel,
 * chute or bumper on a stage that cannot use one.
 */
export function lockerParts(s: SaveData, level?: LevelDef): string[] {
  const extra = ['ramp', 'chute', 'ramp', 'funnel', 'ramp', 'bumper'].slice(0, lvl(s, 'locker'));
  if (!level) return extra;
  const keys = Object.keys(level.parts);
  const fallback = keys.includes('ramp') ? 'ramp' : keys[0];
  return extra
    .map((k) => (keys.includes(k) && (level.id === 0 || PARTS[parseKey(k).t].unlock <= level.id) ? k : fallback))
    .filter((k): k is string => !!k);
}

export const RANKS = [0, 12, 36, 72, 120] as const;
export function rankOf(stars: number): number {
  let r = 0;
  RANKS.forEach((n, i) => {
    if (stars >= n) r = i;
  });
  return r;
}
export const totalStars = (s: SaveData): number => Object.values(s.stars).reduce((a, b) => a + b, 0);
