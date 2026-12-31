// Reasons to come back: level packs (the five chapters), collecting three-star levels and the daily streak.
// Pure functions over the save; no DOM.
import type { SaveData } from '../core/Save';
import { LEVELS } from './Levels';

export const PACK_CLEAR_COINS = 200;
export const PACK_STARS_COINS = 300;
/** a pack's star goal as a share of its maximum */
export const PACK_STAR_SHARE = 0.8;
/** every so many three-star levels pays a reward */
export const THREE_STEP = 5;
export const THREE_COINS = 150;

export interface Pack {
  ch: number;
  levels: number;
  cleared: number;
  stars: number;
  max: number;
  goal: number;
}

export function packs(save: SaveData): Pack[] {
  return [...new Set(LEVELS.map((l) => l.ch))].map((ch) => {
    const got = LEVELS.filter((l) => l.ch === ch).map((l) => save.stars[l.id] ?? 0);
    const max = got.length * 3;
    return { ch, levels: got.length, cleared: got.filter((n) => n > 0).length, stars: got.reduce((a, b) => a + b, 0), max, goal: Math.ceil(max * PACK_STAR_SHARE) };
  });
}

export const threeStarLevels = (save: SaveData): number => LEVELS.filter((l) => (save.stars[l.id] ?? 0) >= 3).length;

/** The next three-star collection reward, or null once every step is behind. */
export function nextThreeGoal(save: SaveData): { have: number; goal: number; need: number; coins: number } | null {
  const have = threeStarLevels(save);
  const goal = (Math.floor(have / THREE_STEP) + 1) * THREE_STEP;
  return goal <= LEVELS.length ? { have, goal, need: goal - have, coins: THREE_COINS } : null;
}

export interface Reward {
  kind: 'packClear' | 'packStars' | 'three';
  /** pack number, or the three-star goal that was reached */
  n: number;
  coins: number;
}

/** Pays every reward that is earned and not yet claimed (also for progress made before this version). */
export function claimRewards(save: SaveData): Reward[] {
  const out: Reward[] = [];
  const claim = (id: string, r: Reward): void => {
    if (save.claimed[id]) return;
    save.claimed[id] = 1;
    save.coins += r.coins;
    out.push(r);
  };
  for (const p of packs(save)) {
    if (p.cleared === p.levels) claim('clear' + p.ch, { kind: 'packClear', n: p.ch, coins: PACK_CLEAR_COINS });
    if (p.stars >= p.goal) claim('stars' + p.ch, { kind: 'packStars', n: p.ch, coins: PACK_STARS_COINS });
  }
  const three = threeStarLevels(save);
  for (let n = THREE_STEP; n <= three; n += THREE_STEP) claim('three' + n, { kind: 'three', n, coins: THREE_COINS });
  return out;
}

/** The streak only counts while the last cleared daily was today or yesterday. */
export function liveStreak(daily: SaveData['daily'], today: string, yesterday: string): number {
  return daily.claimed === today || daily.claimed === yesterday ? daily.streak : 0;
}
