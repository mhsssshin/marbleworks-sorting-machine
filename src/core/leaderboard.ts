// Optional global ranking for the Machine of the Day (IMPROVEMENTS.md "데일리 글로벌 순위").
// One shared Supabase table serves several of the owner's games: this game only ever SELECTs and INSERTs rows with
// game_slug 'marbleworks' and mode 'daily' (the table allows nothing else). The key is the project's publishable
// client key. Scores are client-side and could be forged; there is no server check, on purpose.
// Every call is best-effort: it never throws, never blocks the game, gives up after 3.5 s and is skipped entirely
// when offline, outside CrazyGames / the owner's portal, or in the file:// build. Only a nickname and the score
// (with the sort rate in `wave`) are stored; there is no login.

export const LB_URL = 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards';
export const LB_KEY = 'sb_publishable_B2SaieIHhmnwywknUGgorA_pkfm-Fwh';
export const GAME_SLUG = 'marbleworks';
export const LB_MODE = 'daily';
export const LB_TIMEOUT_MS = 3500;
export const LB_TOP = 20;
export const NICK_MAX = 20;
export const LB_CACHE_MS = 30_000;
/** the owner's games portal; the ranking is live there too */
export const OWN_SITES: readonly string[] = ['mhsssshin.github.io'];

export interface LbRow { nickname: string; score: number; rate: number; at: string }
export type TopResult = { ok: true; rows: LbRow[] } | { ok: false; reason: 'offline' | 'failed' };
export type PostResult = { ok: true } | { ok: false; reason: 'offline' | 'failed' | 'invalid' };

type Resp = { status: number; json(): Promise<unknown> };
/** what the module needs from the page, injectable for unit tests */
export interface LbHost {
  fetch(url: string, init: { method?: string; headers: Record<string, string>; body?: string; signal?: unknown }): Promise<Resp>;
  /** true → no request is made at all */
  offline(): boolean;
  now(): number;
  abort(): { signal: unknown; abort(): void } | null;
  warn(msg: string): void;
}

/** trim, drop control and invisible characters, collapse spaces, at most 20 characters; null when empty */
export function cleanNick(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw
    .replace(/[\t\n\v\f\r]/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return null;
  return Array.from(s).slice(0, NICK_MAX).join('').trim();
}
const cleanInt = (v: unknown, hi: number): number =>
  Math.max(0, Math.min(hi, typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0));

/** rows from the table, defensively: anything malformed is dropped */
export function parseRows(data: unknown): LbRow[] {
  if (!Array.isArray(data)) return [];
  const out: LbRow[] = [];
  for (const r of data) {
    if (typeof r !== 'object' || r === null) continue;
    const o = r as Record<string, unknown>;
    const nickname = cleanNick(o.nickname);
    if (!nickname || typeof o.score !== 'number') continue;
    out.push({ nickname, score: cleanInt(o.score, 1e9), rate: cleanInt(o.wave, 100), at: typeof o.created_at === 'string' ? o.created_at : '' });
  }
  return out;
}

/** today's Top N (UTC day, the same day the Machine of the Day uses) */
export function topQuery(day: string, limit = LB_TOP): string {
  const q = new URLSearchParams({
    select: 'nickname,score,wave,created_at',
    game_slug: `eq.${GAME_SLUG}`,
    mode: `eq.${LB_MODE}`,
    created_at: `gte.${day}T00:00:00Z`,
    order: 'score.desc,created_at.asc',
    limit: String(limit),
  });
  return `${LB_URL}?${q.toString()}`;
}

export class Leaderboard {
  private cache: { at: number; day: string; rows: LbRow[] } | null = null;
  private warned = false;
  constructor(private readonly host: LbHost) {}

  get online(): boolean {
    try {
      return !this.host.offline();
    } catch {
      return false;
    }
  }
  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return { apikey: LB_KEY, Authorization: `Bearer ${LB_KEY}`, ...extra };
  }
  /** one warning line per session at most */
  private warn(msg: string): void {
    if (this.warned) return;
    this.warned = true;
    try {
      this.host.warn(`[ranking] ${msg}`);
    } catch {
      /* nothing */
    }
  }
  private async call(url: string, init: { method?: string; headers: Record<string, string>; body?: string }): Promise<Resp | null> {
    let ctrl: { signal: unknown; abort(): void } | null = null;
    try {
      ctrl = this.host.abort();
    } catch {
      ctrl = null;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((done) => {
      timer = setTimeout(() => {
        ctrl?.abort();
        done(null);
      }, LB_TIMEOUT_MS);
    });
    try {
      const req = this.host.fetch(url, ctrl ? { ...init, signal: ctrl.signal } : init).then(
        (r) => r,
        () => null,
      );
      const r = await Promise.race([req, timeout]);
      if (!r) this.warn('request failed or timed out');
      return r;
    } catch {
      this.warn('request failed');
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async top(day: string, fresh = false): Promise<TopResult> {
    if (!this.online) return { ok: false, reason: 'offline' };
    if (!fresh && this.cache && this.cache.day === day && this.host.now() - this.cache.at < LB_CACHE_MS) return { ok: true, rows: this.cache.rows };
    const r = await this.call(topQuery(day), { headers: this.headers() });
    if (!r || r.status < 200 || r.status >= 300) {
      if (r) this.warn(`HTTP ${r.status}`);
      return { ok: false, reason: 'failed' };
    }
    let data: unknown;
    try {
      data = await r.json();
    } catch {
      this.warn('bad JSON');
      return { ok: false, reason: 'failed' };
    }
    const rows = parseRows(data);
    this.cache = { at: this.host.now(), day, rows };
    return { ok: true, rows };
  }

  /** one INSERT; the game makes sure it happens at most once per run */
  async post(nickname: string, score: number, rate: number): Promise<PostResult> {
    const nick = cleanNick(nickname);
    if (!nick) return { ok: false, reason: 'invalid' };
    if (!this.online) return { ok: false, reason: 'offline' };
    const body = JSON.stringify({ game_slug: GAME_SLUG, mode: LB_MODE, nickname: nick, score: cleanInt(score, 1e9), wave: cleanInt(rate * 100, 100) });
    const r = await this.call(LB_URL, { method: 'POST', headers: this.headers({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body });
    if (!r || r.status < 200 || r.status >= 300) {
      if (r) this.warn(`HTTP ${r.status}`);
      return { ok: false, reason: 'failed' };
    }
    this.cache = null;
    return { ok: true };
  }
}

/** 1-based place a score would take in a Top list (ties go after earlier rows); null past the list */
export function placeOf(rows: LbRow[], score: number): number | null {
  const i = rows.findIndex((r) => score > r.score);
  if (i >= 0) return i + 1;
  return rows.length < LB_TOP ? rows.length + 1 : null;
}

/**
 * Requests only on CrazyGames proper (SDK environment 'crazygames') or on the owner's portal, and only while the
 * browser says it is online. `force` (?e2e&lb=on) lets tests run the online paths against a mocked endpoint.
 */
export function browserHost(env: () => string, force = false): LbHost {
  return {
    fetch: (url, init) => window.fetch(url, init as RequestInit),
    offline: () =>
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      (!force && !(env() === 'crazygames' || OWN_SITES.includes(location.hostname.toLowerCase()))),
    now: () => performance.now(),
    abort: () => (typeof AbortController === 'function' ? new AbortController() : null),
    warn: (m) => console.warn(m),
  };
}

/** last nickname, this device only */
export const NICK_KEY = 'marbleworks.lb.nick';
export function loadNick(): string {
  try {
    return cleanNick(window.localStorage.getItem(NICK_KEY)) ?? '';
  } catch {
    return '';
  }
}
export function storeNick(n: string): void {
  try {
    window.localStorage.setItem(NICK_KEY, n);
  } catch {
    /* private mode */
  }
}
