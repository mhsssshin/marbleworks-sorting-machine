export const SAVE_KEY = 'marbleworks_save_v1';
export const BACKUP_KEY = SAVE_KEY + '_bak';
export const SAVE_VERSION = 2;

export interface GalleryItem {
  id: number;
  code: string;
}
export interface SaveData {
  v: number;
  /** increases on every write; decides which copy (cloud or local) is newer */
  rev: number;
  stars: Record<string, number>;
  best: Record<string, number>;
  coins: number;
  upgrades: Record<string, number>;
  gallery: GalleryItem[];
  daily: { date: string; score: number; rate: number; streak: number; claimed: string };
  /** marbles sorted by machines that used each part type */
  codex: Record<string, number>;
  settings: { mute: boolean; scale: number; marks: boolean; low: boolean };
  /** anonymous local counters, never sent anywhere */
  stats: { runs: number; clears: number; tinkers: number; saves: number; threeStars: number; happy: number };
  /** failures in a row per level (cleared on a clear); every third offers a free Tinker */
  failStreak: Record<string, number>;
  /** results per level by stars [0★, 1★, 2★, 3★], local only, for the dev summary of where players get stuck */
  starLog: Record<string, number[]>;
  /** hint steps (1-3) used on a level that has not been cleared since: kept so leaving does not restore 3★ */
  hintStage: Record<string, number>;
  /** pack and three-star rewards already paid (see game/Meta.ts) */
  claimed: Record<string, number>;
}

export function defaultSave(): SaveData {
  return {
    v: SAVE_VERSION,
    rev: 0,
    stars: {},
    best: {},
    coins: 0,
    upgrades: {},
    gallery: [],
    daily: { date: '', score: 0, rate: 0, streak: 0, claimed: '' },
    codex: {},
    settings: { mute: false, scale: 1, marks: false, low: false },
    stats: { runs: 0, clears: 0, tinkers: 0, saves: 0, threeStars: 0, happy: 0 },
    failStreak: {},
    starLog: {},
    hintStage: {},
    claimed: {},
  };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, lo: number, hi: number, d: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const int = (v: unknown, lo: number, hi: number, d: number): number => Math.floor(num(v, lo, hi, d));

function numMap(v: unknown, lo: number, hi: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (isObj(v)) for (const k of Object.keys(v)) if (typeof v[k] === 'number') out[k] = int(v[k], lo, hi, lo);
  return out;
}

function starLogOf(v: unknown): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  if (!isObj(v)) return out;
  for (const k of Object.keys(v)) {
    const a = v[k];
    if (!/^\d{1,3}$/.test(k) || !Array.isArray(a) || a.length !== 4) continue;
    out[k] = a.map((n) => int(n, 0, 1e7, 0));
  }
  return out;
}

/** Bring any parsed save, of any version or state of damage, to the current shape. */
export function migrate(raw: unknown): SaveData | null {
  if (!isObj(raw) || typeof raw.v !== 'number') return null;
  const d = defaultSave();
  // v1 (the PRD schema): { dailyBest: {date, score}, settings: { mute, quality } }
  const daily = isObj(raw.daily) ? raw.daily : isObj(raw.dailyBest) ? raw.dailyBest : {};
  const set = isObj(raw.settings) ? raw.settings : {};
  const stats = isObj(raw.stats) ? raw.stats : {};
  return {
    v: SAVE_VERSION,
    rev: int(raw.rev, 0, 1e9, 0),
    stars: numMap(raw.stars, 0, 3),
    best: numMap(raw.best, 0, 1e9),
    coins: int(raw.coins, 0, 1e9, 0),
    upgrades: numMap(raw.upgrades, 0, 6),
    gallery: Array.isArray(raw.gallery)
      ? raw.gallery
          .filter((g): g is GalleryItem => isObj(g) && typeof g.code === 'string' && g.code.length <= 200)
          .slice(0, 10)
          .map((g, i) => ({ id: int(g.id, 0, 1e9, i), code: g.code }))
      : [],
    daily: {
      date: typeof daily.date === 'string' ? daily.date.slice(0, 10) : '',
      score: int(daily.score, 0, 1e9, 0),
      rate: num(daily.rate, 0, 1, 0),
      streak: int(daily.streak, 0, 1e5, 0),
      claimed: typeof daily.claimed === 'string' ? daily.claimed.slice(0, 10) : '',
    },
    codex: numMap(raw.codex, 0, 1e9),
    settings: {
      mute: set.mute === true,
      scale: num(set.scale, 1, 1.3, 1),
      marks: set.marks === true,
      low: set.low === true || set.quality === 'low',
    },
    stats: {
      runs: int(stats.runs, 0, 1e9, 0),
      clears: int(stats.clears, 0, 1e9, 0),
      tinkers: int(stats.tinkers, 0, 1e9, 0),
      saves: int(stats.saves, 0, 1e9, 0),
      threeStars: int(stats.threeStars, 0, 1e9, d.stats.threeStars),
      happy: int(stats.happy, 0, 1e9, 0),
    },
    failStreak: numMap(raw.failStreak, 0, 1e6),
    starLog: starLogOf(raw.starLog),
    hintStage: numMap(raw.hintStage, 0, 3),
    claimed: numMap(raw.claimed, 0, 1),
  };
}

export function parseSave(text: string | null | undefined): SaveData | null {
  if (!text) return null;
  try {
    return migrate(JSON.parse(text));
  } catch {
    return null;
  }
}

/** The copy with the higher revision wins; a missing or damaged copy never does. */
export function pickNewest(list: (SaveData | null)[]): SaveData {
  let best: SaveData | null = null;
  for (const s of list) if (s && (!best || s.rev > best.rev)) best = s;
  return best ?? defaultSave();
}

export interface CloudStore {
  getItem(k: string): Promise<string | null>;
  setItem(k: string, v: string): void;
}
export interface LocalStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export class SaveStore {
  data: SaveData = defaultSave();
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private cloud: CloudStore, private local: LocalStore | null) {}

  private readLocal(k: string): string | null {
    try {
      return this.local?.getItem(k) ?? null;
    } catch {
      return null;
    }
  }
  private writeLocal(k: string, v: string): void {
    try {
      this.local?.setItem(k, v);
    } catch {
      /* private mode or quota: the cloud copy still works */
    }
  }

  async load(): Promise<SaveData> {
    const cloud = parseSave(await this.cloud.getItem(SAVE_KEY));
    const local = parseSave(this.readLocal(SAVE_KEY));
    const primary = cloud || local ? null : parseSave(this.readLocal(BACKUP_KEY));
    this.data = pickNewest([cloud, local, primary]);
    return this.data;
  }

  /** Write now: settling a level, buying, changing settings. */
  flush(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.data.rev++;
    const text = JSON.stringify(this.data);
    const prev = this.readLocal(SAVE_KEY);
    if (parseSave(prev)) this.writeLocal(BACKUP_KEY, prev as string);
    this.writeLocal(SAVE_KEY, text);
    this.cloud.setItem(SAVE_KEY, text);
  }

  /** Low priority changes are written at most every 30 seconds. */
  touch(): void {
    this.timer ??= setTimeout(() => this.flush(), 30000);
  }
}

export function safeLocalStorage(): LocalStore | null {
  try {
    const s = window.localStorage;
    s.getItem('x');
    return s;
  } catch {
    return null;
  }
}
