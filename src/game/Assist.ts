// Difficulty help (IMPROVEMENTS.md "난이도 보조"): consecutive failures per level are kept in the save, and every
// third one in a row offers one free Tinker charge for the next pour (no ad). A clear resets the count.
// Every result is also tallied by stars per level, so a debug summary (dev mode) shows where players get stuck.
import type { SaveData } from '../core/Save';

export const ASSIST_AFTER = 3;

/** Record one finished run of a numbered level. Returns true when this failure should offer the free Tinker. */
export function recordRun(s: SaveData, id: number, stars: number): boolean {
  const k = String(id);
  const log = (s.starLog[k] ??= [0, 0, 0, 0]);
  log[Math.max(0, Math.min(3, stars))]++;
  if (stars > 0) {
    delete s.failStreak[k];
    return false;
  }
  const n = (s.failStreak[k] ?? 0) + 1;
  s.failStreak[k] = n;
  return n % ASSIST_AFTER === 0;
}

export interface StarRow { level: number; runs: number; s0: number; s1: number; s2: number; s3: number; failRate: number; streak: number }

/** Levels by how often they are failed (then by runs): the top of the list is where players get stuck. */
export function starSummary(s: SaveData): StarRow[] {
  return Object.entries(s.starLog)
    .map(([k, [s0, s1, s2, s3]]) => {
      const runs = s0 + s1 + s2 + s3;
      return { level: Number(k), runs, s0, s1, s2, s3, failRate: runs ? s0 / runs : 0, streak: s.failStreak[k] ?? 0 };
    })
    .filter((r) => r.runs > 0)
    .sort((a, b) => b.failRate - a.failRate || b.runs - a.runs || a.level - b.level);
}
