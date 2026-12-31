import { Audio } from '../core/Audio';
import { t, tk } from '../core/i18n';
import { SaveData, SaveStore } from '../core/Save';
import { browserHost, Leaderboard } from '../core/leaderboard';
import { recordRun, starSummary } from './Assist';
import { Diagnosis, diagnose, Loss } from './Diagnosis';
import { focusPart, HINT_STAGES, silhouette, Zone, zoneOf } from './Hints';
import { claimRewards, nextThreeGoal } from './Meta';
import { BOARD_H, FIXED_DT, MAX_FRAME_DT } from '../physics/World';
import { Renderer } from '../render/Renderer';
import { MARBLE } from '../render/textures';
import { sdk } from '../sdk/CrazyGames';
import { computeLayout, Insets, Layout } from '../ui/layout';
import { Screens } from '../ui/Screens';
import { Ui } from '../ui/Ui';
import { decodeBlueprint, encodeBlueprint } from './Blueprint';
import { DEMO } from './demo';
import { DAILY_ID, dailyLevel, LEVELS, utcDate } from './Levels';
import { Machine, MachineOptions } from './Machine';
import { canPlace, CELL, footprint, PART_TYPES, PARTS, rotateStep } from './Parts';
import { HINT_AD_COOLDOWN, secondsLeft } from './Rewards';
import { RunResult, scoreRun, starCap } from './Scoring';
import { budgetOf, LevelDef, Part, parseKey, partKey, PartType, totalOf, unpack } from './types';
import { buy, gallerySlots, lockerParts, lvl, pourSlow, SLOW_COOLDOWN, slowSeconds, tinkerCharges, UpgradeId } from './Upgrades';

type Mode = 'title' | 'build' | 'run' | 'result';
interface Drag {
  key: string;
  /** index in parts when moving an existing part, -1 for a new one */
  from: number;
  part: Part;
  pointer: number;
  startX: number;
  startY: number;
  moved: boolean;
  ok: boolean;
  touch: boolean;
  /** tapped part was already selected: a tap then turns it */
  again: boolean;
  /** placed by this very gesture (one tap on the tray): dragging it back to the tray cancels it */
  fresh?: boolean;
}

export const PARTS_PRICE = 150;
const STAR_COINS = 40;
const DAILY_COINS = 150;
const DEFAULT_ROT: Partial<Record<PartType, number>> = { ramp: 2, gate: 2, reverse: 0 };
/** on level 1 a funnel arrives already leaning, so dropping it under the marbles works too */
const LEVEL1_FUNNEL_ROT = 18;

export class Game {
  mode: Mode = 'title';
  level: LevelDef = DEMO;
  parts: Part[] = [];
  undo: Part[][] = [];
  machine: Machine | null = null;
  tinkers = 0;
  tinkerMode = false;
  speed: 1 | 2 = 1;
  readonly audio = new Audio();
  readonly renderer: Renderer;
  readonly ui: Ui;
  readonly screens: Screens;
  private lay!: Layout;
  private selected = -1;
  private drag: Drag | null = null;
  private armed = '';
  /** hint step on this level, 0 to HINT_STAGES */
  private hints = 0;
  private fails = 0;
  /** misses counted when the last free hint was taken: one free step per miss */
  private hintFails = 0;
  /** why the last pour failed; stays on the board until the next one */
  private diag: Diagnosis | null = null;
  private diagText = '';
  /** the sentence is hidden once the player starts fixing; the marks stay */
  private diagNote = false;
  /** end of the hint ad cooldown (ms timestamp); it carries over between levels */
  private hintAdUntil = 0;
  private bonusRamps = 0;
  private adTinkerUsed = false;
  /** v1.1 difficulty help: a free Tinker taken after three misses in a row, added at the next pour */
  freeTinker = false;
  /** v1.1 optional daily ranking; requests only on CrazyGames / the owner's portal (see core/leaderboard.ts) */
  readonly lb = new Leaderboard(browserHost(() => sdk.env, /[?&]e2e/.test(location.search) && /[?&]lb=on/.test(location.search)));
  /** the daily run's post state: one post per run at most */
  runPost: 'ask' | 'sending' | 'sent' | 'failed' | 'skipped' = 'skipped';
  /** dev mode (vite dev server, or ?dev) shows the stars-per-level summary on the ` key */
  readonly dev = import.meta.env.DEV || /[?&]dev/.test(location.search);
  private slateUsed = false;
  private clearsSinceAd = 0;
  private paused = false;
  private adPaused = false;
  private acc = 0;
  private last = 0;
  private time = 0;
  private gear = 0;
  private gearSpeed = 0;
  private binPunch: number[] = [];
  private kicks: number[] = [];
  private slowUntil = 0;
  private slowAt = -999;
  private stampSlow = 0;
  private endTimer = -1;
  /** selection when the first finger went down */
  private before = -1;
  private pinch: { a: number; b: number; angle: number } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private introUntil = 0;
  private savesThisRun = 0;

  constructor(private store: SaveStore) {
    this.renderer = new Renderer(document.querySelector('#game') as HTMLCanvasElement);
    this.ui = new Ui(this);
    this.screens = new Screens(this);
    sdk.onAdPause = (on) => {
      this.adPaused = on;
      this.audio.mute('ad', on);
      this.ui.wait(on);
    };
    sdk.onMute = (on) => this.audio.mute('portal', on);
    this.audio.mute('user', this.save.settings.mute);
    this.ui.muteIcon(this.save.settings.mute);
    this.bindInput();
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      this.audio.mute('hidden', document.hidden);
      this.last = 0;
      if (document.hidden) this.store.flush();
    });
    // a first visit starts on the bench, so the first drag is possible at once; later visits see the title
    if (!Object.keys(this.save.stars).length) this.enter(LEVELS[0]);
    else this.toTitle();
  }

  get save(): SaveData {
    return this.store.data;
  }

  // ------------------------------------------------------------------ flow

  toTitle(): void {
    sdk.gameplayStop();
    this.reset(DEMO);
    this.mode = 'title';
    this.parts = DEMO.sol.map(unpack);
    this.machine = new Machine(DEMO, this.parts, { demo: true, slow: 0.7 });
    // pre-roll, so marbles are already being sorted on the very first frame
    for (let i = 0; i < 60 * 7; i++) this.machine.step();
    this.machine.events.length = 0;
    this.ui.close();
    this.ui.hud.classList.add('hidden');
    this.ui.title(true, this.unlocked(9), !!this.save.stars[1]);
    this.resize();
  }

  unlocked(id: number): boolean {
    return id === 1 || (id <= LEVELS.length && (this.save.stars[id - 1] ?? 0) > 0);
  }
  /** First level without a star, or the first one below three stars once all are cleared. */
  nextLevelId(): number {
    const open = LEVELS.find((l) => !this.save.stars[l.id]);
    return (open ?? LEVELS.find((l) => this.save.stars[l.id] < 3) ?? LEVELS[LEVELS.length - 1]).id;
  }
  today(): string {
    return utcDate();
  }
  yesterday(): string {
    return utcDate(new Date(Date.now() - 864e5));
  }
  private dailyCache: { date: string; level: LevelDef } | null = null;
  dailyLevel(): LevelDef {
    const date = this.today();
    if (this.dailyCache?.date !== date) this.dailyCache = { date, level: dailyLevel(date) };
    return this.dailyCache!.level;
  }

  startNext(): void {
    this.audio.unlock();
    this.startLevel(this.nextLevelId());
  }
  startDaily(): void {
    this.audio.unlock();
    this.enter(this.dailyLevel());
  }
  startLevel(id: number): void {
    this.audio.unlock();
    if (this.unlocked(id)) this.enter(LEVELS[id - 1]);
  }

  private reset(l: LevelDef): void {
    this.level = l;
    this.parts = [];
    this.undo = [];
    this.machine = null;
    this.selected = -1;
    this.drag = null;
    this.armed = '';
    this.hints = 0;
    this.fails = 0;
    this.hintFails = 0;
    this.diag = null;
    this.diagText = '';
    this.diagNote = false;
    this.bonusRamps = 0;
    this.adTinkerUsed = false;
    this.freeTinker = false;
    this.slateUsed = false;
    this.paused = false;
    this.binPunch = l.bins.map(() => 0);
    this.kicks = [];
    this.renderer.fx.reset();
    this.audio.motorOn(false);
  }

  private enter(l: LevelDef): void {
    this.reset(l);
    // hints used here before still count until the level is cleared
    if (l.id !== DAILY_ID) this.hints = this.save.hintStage[l.id] ?? 0;
    this.ui.title(false, false, false);
    this.ui.hud.classList.remove('hidden');
    this.build();
    const fresh = l.id > 1 && !this.save.stars[l.id] ? PART_TYPES.find((p) => PARTS[p].unlock === l.id && this.hasPart(l, p)) : undefined;
    if (fresh) {
      this.screens.newPart(fresh, fresh === 'gate' ? Number(Object.keys(l.parts).find((k) => k.startsWith('gate'))![4]) : -1);
      this.introUntil = this.time + 6;
    } else this.introUntil = this.time + 2.2;
  }
  private hasPart(l: LevelDef, p: PartType): boolean {
    return Object.keys(l.parts).some((k) => parseKey(k).t === p);
  }

  private build(): void {
    this.mode = 'build';
    this.machine = null;
    this.tinkerMode = false;
    this.selected = -1;
    this.endTimer = -1;
    this.stampSlow = 0;
    this.slowUntil = 0;
    this.audio.motorOn(false);
    this.renderer.fx.clearHeap();
    this.ui.close();
    this.paused = false;
    sdk.gameplayStart();
    this.resize();
  }

  backToBuild(): void {
    this.build();
  }
  retry(): void {
    this.build();
  }

  pour(): void {
    if (this.mode !== 'build' || !this.parts.length || this.ui.modal || this.adPaused) return;
    this.audio.unlock();
    this.drag = null;
    this.armed = '';
    this.selected = -1;
    const daily = this.level.id === DAILY_ID;
    const opt: MachineOptions = daily
      ? {}
      : { slow: pourSlow(this.save), rescues: lvl(this.save, 'magnet'), safe: this.level.id === 1 };
    this.machine = new Machine(this.level, this.parts, { ...opt, trace: true });
    this.diag = null;
    this.diagNote = false;
    this.mode = 'run';
    this.tinkers = daily ? 2 : tinkerCharges(this.save);
    if (this.freeTinker && !daily) {
      this.tinkers++;
      this.freeTinker = false;
    }
    this.tinkerMode = false;
    this.adTinkerUsed = false;
    this.slateUsed = false;
    this.savesThisRun = 0;
    this.slowAt = -999;
    this.acc = 0;
    this.binPunch = this.level.bins.map(() => 0);
    this.kicks = this.parts.map(() => 0);
    this.renderer.fx.clearHeap();
    this.save.stats.runs++;
    this.audio.pour();
    this.audio.motorOn(true);
    sdk.gameplayStart();
  }

  private finish(): void {
    const m = this.machine!;
    this.mode = 'result';
    this.tinkerMode = false;
    this.selected = -1;
    this.audio.motorOn(false);
    sdk.gameplayStop();
    const r = scoreRun({
      sorted: m.sorted, total: m.total, comboBonus: m.comboBonus, bumps: m.bumps,
      spareParts: budgetOf(this.level) - this.parts.length, elapsed: m.elapsed, targetTime: this.level.time,
      hintStage: this.hints,
    });
    const s = this.save;
    const id = this.level.id;
    if (id === 1 && r.stars === 0) r.stars = 1;
    let earned = r.coins;
    let best = false;
    let assist = false;
    const firstPerfect = r.perfect && s.stats.happy === 0;
    if (id === DAILY_ID) {
      const today = this.today();
      const d = s.daily;
      if (d.date !== today) {
        d.date = today;
        d.score = 0;
        d.rate = 0;
      }
      best = r.score > d.score;
      if (best) {
        d.score = r.score;
        d.rate = r.rate;
      }
      if (r.stars > 0 && d.claimed !== today) {
        d.streak = d.claimed === this.yesterday() ? d.streak + 1 : 1;
        d.claimed = today;
        earned += DAILY_COINS;
        if (r.stars === 3) sdk.happytime();
      }
    } else {
      const had = s.stars[id] ?? 0;
      if (r.stars > had) {
        earned += (r.stars - had) * STAR_COINS;
        s.stars[id] = r.stars;
      }
      best = r.stars > 0 && r.score > (s.best[id] ?? 0);
      if (best) s.best[id] = r.score;
      // the free Tinker is not offered on level 1 (it cannot be failed) or while one is already waiting
      assist = recordRun(s, id, r.stars) && id > 1 && !this.freeTinker;
      // cleared: a later visit starts without hints. Missed: they are remembered
      if (r.stars > 0) delete s.hintStage[id];
      else if (this.hints) s.hintStage[id] = this.hints;
    }
    if (r.stars === 0) {
      this.diag = diagnose(m);
      this.diagText = this.lossText(this.diag);
      this.diagNote = true;
    }
    const rewards = claimRewards(s);
    this.runPost = id === DAILY_ID && r.score > 0 ? 'ask' : 'skipped';
    s.coins += earned;
    for (const p of new Set(this.parts.map((q) => q.t))) s.codex[p] = (s.codex[p] ?? 0) + m.sorted;
    if (r.stars > 0) {
      s.stats.clears++;
      this.fails = 0;
      this.hintFails = 0;
      this.clearsSinceAd++;
    } else this.fails++;
    if (r.stars === 3 && ++s.stats.threeStars % 10 === 0) sdk.happytime();
    if (firstPerfect) {
      s.stats.happy = 1;
      sdk.happytime();
    }
    this.store.flush();
    this.ui.tools(null, this.lay.board);
    this.ui.tip('');
    this.lastResult = r;
    this.screens.result(r, {
      jam: m.jammed, earned, best,
      slate: r.stars === 0 && !this.slateUsed && m.sorted / m.total >= 0.6,
      canSave: id !== DAILY_ID, last: id === LEVELS.length, assist, daily: id === DAILY_ID,
      cap: starCap(this.hints), hintTip: this.hintAvailable(), rewards, nextThree: id === DAILY_ID ? null : nextThreeGoal(s),
      why: r.stars === 0 && this.diag ? { level: this.level, parts: this.parts, diag: this.diag, text: this.diagText, sorted: m.sorted, total: m.total } : null,
    });
  }
  lastResult: RunResult | null = null;

  /** One sentence about the biggest group of lost marbles. */
  private lossText(d: Diagnosis): string {
    const top: Loss | undefined = d.losses[0];
    if (!top) return '';
    const part = top.part >= 0 ? this.parts[top.part] : undefined;
    const v = { n: top.count, c: tk('c' + top.color), part: part ? this.partLabel(part) : '', box: top.bin >= 0 ? tk('c' + this.level.bins[top.bin].c) : '' };
    const key =
      top.kind === 'wrong' ? 'lossWrong' : top.kind === 'full' ? 'lossFull' : top.kind === 'stuck' ? (part ? 'lossStuck' : 'lossStuckFree') : part ? 'lossFloor' : 'lossFree';
    const rest = d.missed - top.count;
    return t(key, v) + (rest > 0 ? ` (${t('lossMore', { n: rest })})` : '');
  }
  private partLabel(p: { t: PartType; c: number }): string {
    return p.t === 'gate' ? t('gateOf', { c: tk('c' + p.c) }) : tk(p.t);
  }

  async next(): Promise<void> {
    const id = this.level.id;
    if (this.clearsSinceAd >= 3 && id >= 4) {
      this.clearsSinceAd = 0;
      await sdk.showAd('midgame');
    }
    if (id < LEVELS.length) this.startLevel(id + 1);
    else this.toTitle();
  }

  pause(): void {
    if (this.ui.modal || (this.mode !== 'build' && this.mode !== 'run')) return;
    this.openMenu();
    this.screens.pause();
  }
  private openMenu(): void {
    this.paused = true;
    this.audio.motorOn(false);
    sdk.gameplayStop();
  }
  closeMenu(): void {
    if (this.mode === 'result') return;
    this.ui.close();
    this.paused = false;
    if (this.mode === 'title') {
      this.ui.title(true, this.unlocked(9), !!this.save.stars[1]);
      return;
    }
    if (this.mode === 'run') this.audio.motorOn(true);
    sdk.gameplayStart();
  }

  toggleMute(): void {
    const s = this.save.settings;
    s.mute = !s.mute;
    this.audio.mute('user', s.mute);
    this.ui.muteIcon(s.mute);
    this.store.flush();
  }
  settingsChanged(): void {
    this.store.flush();
    this.resize();
  }
  buyUpgrade(id: UpgradeId): boolean {
    if (!buy(this.save, id)) return false;
    this.audio.coin();
    this.store.flush();
    return true;
  }

  // ------------------------------------------------------------------ inventory and building

  inventory(): { key: string; left: number }[] {
    const inv: Record<string, number> = { ...this.level.parts };
    if (this.level.id > 1) for (const k of lockerParts(this.save, this.level)) inv[k] = (inv[k] ?? 0) + 1;
    if (this.bonusRamps) {
      const k = 'ramp' in inv ? 'ramp' : Object.keys(inv)[0];
      if (k) inv[k] += this.bonusRamps;
    }
    for (const p of this.parts) inv[partKey(p)]--;
    if (this.drag && this.drag.from < 0) inv[this.drag.key]--;
    return Object.keys(inv).map((key) => ({ key, left: Math.max(0, inv[key]) }));
  }
  private leftOf(key: string): number {
    return this.inventory().find((i) => i.key === key)?.left ?? 0;
  }

  private remember(): void {
    this.diagNote = false;
    this.undo.push(this.parts.map((p) => ({ ...p })));
    if (this.undo.length > 60) this.undo.shift();
  }
  undoLast(): void {
    const p = this.undo.pop();
    if (!p || this.mode !== 'build') return;
    this.parts = p;
    this.selected = -1;
    this.audio.turn();
  }
  clearParts(): void {
    if (!this.parts.length) return;
    this.remember();
    this.parts = [];
    this.selected = -1;
  }
  removeSelected(): void {
    if (this.mode !== 'build' || this.selected < 0) return;
    this.remember();
    this.parts.splice(this.selected, 1);
    this.selected = -1;
    this.audio.pick();
  }

  /** The part the current hint step is about. */
  private hintFocus(): Part | null {
    return focusPart(this.revealOrder(), this.parts);
  }
  /** Ghosts on the board: none at step 1 (see hintZone), a rough outline at step 2, the answer at step 3. */
  hintParts(): Part[] {
    if (this.hints >= HINT_STAGES) return this.revealOrder().filter((h) => !this.parts.some((p) => same(p, h)));
    const f = this.hints === 2 ? this.hintFocus() : null;
    return f ? [silhouette(f)] : [];
  }
  private hintZone(): Zone | null {
    const f = this.hints === 1 ? this.hintFocus() : null;
    return f ? zoneOf(f) : null;
  }
  private hintNote(): string {
    if (!this.hints) return '';
    const f = this.hintFocus();
    if (!f) return '';
    const z = zoneOf(f);
    const text = this.hints === 1 ? t('hint1', { part: this.partLabel(f), zone: tk(`z${z.row}${z.col}`) }) : t(this.hints === 2 ? 'hint2' : 'hint3');
    return `${text} · ${t('hintCap', { s: '★'.repeat(starCap(this.hints)) })}`;
  }
  /** a free step after a miss, one per miss; not on level 1 or the daily */
  hintAvailable(): boolean {
    return this.level.id > 1 && this.fails > this.hintFails && this.hints < HINT_STAGES;
  }
  /** stars still possible after one more step */
  nextHintCap(): number {
    return starCap(this.hints + 1);
  }
  hintStage(): number {
    return this.hints;
  }
  showHint(): void {
    if (!this.hintAvailable()) return;
    this.hintFails = this.fails;
    this.takeHint();
  }
  private takeHint(): void {
    this.hints = Math.min(HINT_STAGES, this.hints + 1);
    this.save.hintStage[this.level.id] = this.hints;
    this.store.flush();
  }
  private revealOrder(): Part[] {
    return this.level.sol.map(unpack).sort((a, b) => a.y - b.y);
  }
  /** The HUD hint ad: not on level 1 or the daily, and only while there is a step left. */
  adHintOffered(): boolean {
    return this.level.id > 2 && this.hints < HINT_STAGES && !!this.hintFocus();
  }
  adHintWait(): number {
    return secondsLeft(this.hintAdUntil, Date.now());
  }
  /** Without an ad nothing is given: a short note points to the free hint, which works as before. */
  async adHint(): Promise<void> {
    if (this.mode !== 'build' || this.ui.modal || this.adPaused || !this.adHintOffered() || this.adHintWait()) return;
    const level = this.level;
    if (!sdk.canReward || !(await sdk.showAd('rewarded'))) {
      this.ui.toast(t('hintNoAd'));
      return;
    }
    this.hintAdUntil = Date.now() + HINT_AD_COOLDOWN;
    if (this.level !== level) return;
    this.takeHint();
  }
  /** the free Tinker after three misses in a row: added to the next pour, no ad */
  takeAssist(): void {
    this.freeTinker = true;
    this.audio.coin();
  }
  /** levels by how often they are failed (dev summary) */
  starSummary(): ReturnType<typeof starSummary> {
    return starSummary(this.save);
  }
  extraAvailable(): boolean {
    return this.level.id >= 5 && !this.bonusRamps;
  }
  offerParts(): void {
    this.openMenu();
    this.screens.offer('parts', PARTS_PRICE);
  }
  buyParts(price: number): void {
    if (this.save.coins < price) return;
    this.save.coins -= price;
    this.store.flush();
    this.audio.coin();
    this.bonusRamps = 2;
    this.closeMenu();
    this.resize();
  }
  async takeOffer(kind: 'tinker' | 'parts'): Promise<void> {
    const ok = await sdk.showAd('rewarded');
    if (!ok) {
      this.screens.offer(kind, PARTS_PRICE);
      return;
    }
    if (kind === 'tinker') {
      this.tinkers++;
      this.adTinkerUsed = true;
    } else this.bonusRamps = 2;
    this.closeMenu();
    if (kind === 'tinker') this.tinkerMode = true;
    else this.resize();
  }
  async cleanSlate(): Promise<void> {
    if (!(await sdk.showAd('rewarded'))) {
      document.querySelector<HTMLButtonElement>('#slate')!.disabled = true;
      this.ui.toast(t('unavailable'));
      return;
    }
    this.slateUsed = true;
    this.machine!.repour();
    this.renderer.fx.clearHeap();
    this.ui.close();
    this.mode = 'run';
    this.endTimer = -1;
    this.audio.pour();
    this.audio.motorOn(true);
    sdk.gameplayStart();
  }

  // ------------------------------------------------------------------ blueprints

  saveBlueprint(): boolean {
    const g = this.save.gallery;
    const code = encodeBlueprint(this.level.id, this.parts);
    if (g.some((x) => x.code === code)) return true;
    if (g.length >= gallerySlots(this.save)) return false;
    g.push({ id: g.reduce((a, b) => Math.max(a, b.id), 0) + 1, code });
    this.store.flush();
    return true;
  }
  removeBlueprint(id: number): void {
    this.save.gallery = this.save.gallery.filter((x) => x.id !== id);
    this.store.flush();
  }
  loadBlueprint(code: string): void {
    const b = decodeBlueprint(code);
    const l = b && LEVELS[b.level - 1];
    if (!b || !l) return this.ui.toast(t('badCode'));
    if (!this.unlocked(l.id)) return this.ui.toast(t('lockedCode'));
    this.enter(l);
    this.ui.close();
    this.paused = false;
    // place what this player's tray and the board allow
    for (const p of b.parts) if (this.leftOf(partKey(p)) > 0 && canPlace(l, this.parts, p)) this.parts.push(p);
  }

  // ------------------------------------------------------------------ editing with pointer and keys

  private toWorld(x: number, y: number): [number, number] {
    return [(x - this.lay.ox) / this.lay.scale, (y - this.lay.oy) / this.lay.scale];
  }
  toScreen(wx: number, wy: number): [number, number] {
    return [this.lay.ox + wx * this.lay.scale, this.lay.oy + wy * this.lay.scale];
  }
  private partAt(x: number, y: number): number {
    const [wx, wy] = this.toWorld(x, y);
    const slop = 12 / this.lay.scale;
    let best = -1;
    let bd = slop;
    this.parts.forEach((p, i) => {
      for (const [fx, fy, r] of footprint(p)) {
        const d = Math.hypot(fx - wx, fy - wy) - r;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
    });
    return best;
  }

  private newPart(key: string): Part {
    const k = parseKey(key);
    const r = this.level.id === 1 && k.t === 'funnel' ? LEVEL1_FUNNEL_ROT : (DEFAULT_ROT[k.t] ?? 0);
    return { ...k, x: 13, y: 12, r };
  }

  /** Nearest legal cell to the middle of the board, for one-tap placement. */
  private freeSpot(key: string): Part | null {
    const base = this.newPart(key);
    const ax = this.level.id === 1 ? this.level.hoppers[0].x : 13;
    const ay = this.level.id === 1 ? 13 : 12;
    let best: Part | null = null;
    let bd = Infinity;
    for (let y = 4; y <= 25; y++)
      for (let x = 1; x <= 25; x++) {
        const d = (x - ax) ** 2 + (y - ay) ** 2;
        if (d >= bd) continue;
        const p = { ...base, x, y };
        if (canPlace(this.level, this.parts, p)) {
          best = p;
          bd = d;
        }
      }
    return best;
  }

  grabFromTray(key: string, e: PointerEvent): void {
    if (this.mode !== 'build' || this.ui.modal) return;
    if (this.leftOf(key) <= 0) return this.audio.deny();
    this.armed = '';
    const spot = this.freeSpot(key);
    if (!spot) {
      // nowhere legal to put it right now: fall back to tap-the-board placement
      this.selected = -1;
      this.audio.pick();
      this.drag = {
        key, from: -1, part: this.newPart(key), pointer: e.pointerId, startX: e.clientX, startY: e.clientY,
        moved: false, ok: false, touch: e.pointerType !== 'mouse', again: false,
      };
      return;
    }
    // one tap/click places the part; keeping the finger down and dragging moves it in the same gesture
    this.remember();
    this.parts.push(spot);
    const at = this.parts.length - 1;
    // on level 1 the next thing to do is pour, so no tool buttons pop up over the new part
    this.selected = this.level.id === 1 ? -1 : at;
    this.kicks[at] = 1;
    this.audio.place();
    this.renderer.fx.dust(spot.x * CELL, spot.y * CELL + 8, 6);
    this.drag = {
      key, from: at, part: { ...spot }, pointer: e.pointerId, startX: e.clientX, startY: e.clientY,
      moved: false, ok: true, touch: e.pointerType !== 'mouse', again: false, fresh: true,
    };
  }

  private bindInput(): void {
    const c = this.renderer.el;
    c.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', (e) => this.move(e));
    addEventListener('pointerup', (e) => this.up(e, false));
    addEventListener('pointercancel', (e) => this.up(e, true));
    addEventListener('wheel', (e) => {
      if ((e.target as HTMLElement).closest?.('.scroll')) return;
      e.preventDefault();
      if (this.mode === 'build' && !this.ui.modal) this.rotateSelected(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => this.key(e));
    for (const n of ['gesturestart', 'dblclick']) addEventListener(n, (e) => e.preventDefault(), { passive: false });
  }

  private down(e: PointerEvent): void {
    this.audio.unlock();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) this.before = this.selected;
    if (this.pointers.size === 2 && this.mode === 'build' && !this.ui.modal && (this.before >= 0 || this.selected >= 0)) {
      // the first finger may have landed beside the part and cleared the selection
      if (this.before >= 0 && this.before < this.parts.length) this.selected = this.before;
      if (!this.drag?.moved) this.drag = null;
      const [a, b] = [...this.pointers.keys()];
      this.pinch = { a, b, angle: this.pinchAngle(a, b) };
      return;
    }
    if (this.ui.modal) return;
    const hit = this.partAt(e.clientX, e.clientY);
    if (this.mode === 'run') {
      if (!this.tinkerMode) return;
      if (hit >= 0) {
        this.selected = hit;
        this.audio.pick();
      } else if (this.selected >= 0) this.selected = -1;
      else this.toggleTinker();
      return;
    }
    if (this.mode !== 'build') return;
    if (this.armed) {
      const part = this.newPart(this.armed);
      this.drag = { key: this.armed, from: -1, part, pointer: e.pointerId, startX: e.clientX, startY: e.clientY, moved: true, ok: false, touch: false, again: false };
      this.armed = '';
      this.move(e);
      return;
    }
    if (hit < 0) {
      this.selected = -1;
      return;
    }
    const again = this.selected === hit;
    this.selected = hit;
    this.drag = {
      key: partKey(this.parts[hit]), from: hit, part: { ...this.parts[hit] }, pointer: e.pointerId, startX: e.clientX, startY: e.clientY,
      moved: false, ok: true, touch: e.pointerType !== 'mouse', again,
    };
  }

  private pinchAngle(a: number, b: number): number {
    const p = this.pointers.get(a)!;
    const q = this.pointers.get(b)!;
    return Math.atan2(q.y - p.y, q.x - p.x);
  }

  private move(e: PointerEvent): void {
    const pt = this.pointers.get(e.pointerId);
    if (pt) {
      pt.x = e.clientX;
      pt.y = e.clientY;
    }
    if (this.pinch) {
      const { a, b } = this.pinch;
      if (!this.pointers.has(a) || !this.pointers.has(b)) return;
      let d = this.pinchAngle(a, b) - this.pinch.angle;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      const steps = Math.trunc(d / (Math.PI / 12));
      if (steps) {
        this.pinch.angle += steps * (Math.PI / 12);
        for (let i = Math.abs(steps); i > 0; i--) this.rotateSelected(Math.sign(steps));
      }
      return;
    }
    const d = this.drag;
    if (!d || d.pointer !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 7) {
      d.moved = true;
      if (d.from >= 0) this.audio.pick();
    }
    if (!d.moved) return;
    // on touch the part floats above the finger so it stays visible
    const [wx, wy] = this.toWorld(e.clientX, e.clientY - (d.touch ? 46 : 0));
    const others = this.parts.filter((_, i) => i !== d.from);
    // only the last hint step is exact enough to snap to
    const hint = this.hints >= HINT_STAGES ? this.hintParts().find((h) => partKey(h) === d.key && Math.hypot(h.x * CELL - wx, h.y * CELL - wy) < 40) : undefined;
    if (hint) {
      Object.assign(d.part, hint);
      d.ok = canPlace(this.level, others, d.part);
      if (d.ok) return;
    }
    const x = Math.round(wx / CELL);
    const y = Math.round(wy / CELL);
    d.part.x = x;
    d.part.y = y;
    d.ok = canPlace(this.level, others, d.part);
    if (!d.ok) {
      // magnetic snap to the nearest legal hole
      const near = this.nearest(d.part, others, wx, wy);
      if (near) {
        d.part = near;
        d.ok = true;
      }
    }
  }

  private nearest(p: Part, others: Part[], wx: number, wy: number): Part | null {
    let best: Part | null = null;
    let bd = 44;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const q = { ...p, x: p.x + dx, y: p.y + dy };
        const dist = Math.hypot(q.x * CELL - wx, q.y * CELL - wy);
        if (dist < bd && canPlace(this.level, others, q)) {
          bd = dist;
          best = q;
        }
      }
    return best;
  }

  private up(e: PointerEvent, cancel: boolean): void {
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size < 2) this.pinch = null;
      this.drag = null;
      return;
    }
    const d = this.drag;
    if (!d || d.pointer !== e.pointerId) return;
    this.drag = null;
    if (cancel) return;
    if (!d.moved) {
      if (d.from < 0) this.armed = d.key;
      else if (d.again) this.rotateSelected(1);
      return;
    }
    if (!d.ok && d.from >= 0) {
      const [, wy] = this.toWorld(e.clientX, e.clientY);
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('#tray');
      if (over || wy > BOARD_H + 30) {
        if (d.fresh) {
          // dragged straight back to the tray: cancel the one-tap placement
          this.parts.splice(d.from, 1);
          this.selected = -1;
          this.audio.pick();
        } else this.removeSelected();
      } else this.audio.deny();
      return;
    }
    if (!d.ok) return this.audio.deny();
    this.remember();
    if (d.from >= 0) {
      this.parts[d.from] = d.part;
      this.selected = d.from;
    } else {
      this.parts.push(d.part);
      // on level 1 the next thing to do is pour, so no tool buttons pop up over the new part
      this.selected = this.level.id === 1 ? -1 : this.parts.length - 1;
    }
    this.kicks[this.parts.indexOf(d.part)] = 1;
    this.audio.place();
    this.renderer.fx.dust(d.part.x * CELL, d.part.y * CELL + 8, 6);
  }

  rotateSelected(dir: number): void {
    if (this.mode === 'run') {
      const p = this.parts[this.selected];
      if (p && this.tinkerMode) this.applyTinker({ ...p, r: rotateStep(p.t, p.r, dir) });
      return;
    }
    if (this.mode !== 'build') return;
    if (this.drag && this.drag.moved) {
      this.drag.part.r = rotateStep(this.drag.part.t, this.drag.part.r, dir);
      this.drag.ok = canPlace(this.level, this.parts.filter((_, i) => i !== this.drag!.from), this.drag.part);
      this.audio.turn();
      return;
    }
    const p = this.parts[this.selected];
    if (!p || PARTS[p.t].rot === 'none') return;
    // skip over angles that would clip a neighbour
    let r = p.r;
    for (let i = 0; i < 24; i++) {
      r = rotateStep(p.t, r, dir);
      if (canPlace(this.level, this.parts.filter((q) => q !== p), { ...p, r })) break;
    }
    if (r === p.r) return this.audio.deny();
    this.remember();
    this.parts[this.selected] = { ...p, r };
    this.audio.turn();
  }

  // ------------------------------------------------------------------ tinkering

  toggleTinker(): void {
    if (this.mode !== 'run' || !this.machine || this.machine.over || this.ui.modal) return;
    if (this.tinkerMode) {
      this.tinkerMode = false;
      this.selected = -1;
      return;
    }
    if (this.tinkers <= 0) {
      if (this.adTinkerUsed) return this.audio.deny();
      this.openMenu();
      this.screens.offer('tinker', 0);
      return;
    }
    this.tinkerMode = true;
    this.selected = this.parts.length === 1 ? 0 : -1;
    if (this.tinkers === 1) this.audio.heart();
  }
  nudge(dx: number, dy: number): void {
    const p = this.parts[this.selected];
    if (p && this.tinkerMode) this.applyTinker({ ...p, x: p.x + dx, y: p.y + dy });
  }
  private applyTinker(next: Part): void {
    const cur = this.parts[this.selected];
    if (!cur || this.tinkers <= 0 || same(cur, next)) return;
    if (!canPlace(this.level, this.parts.filter((q) => q !== cur), next)) return this.audio.deny();
    this.tinkers--;
    this.save.stats.tinkers++;
    this.store.touch();
    this.parts[this.selected] = next;
    this.machine!.tinker(this.selected, next);
    this.kicks[this.selected] = 1;
    this.audio.turn();
    this.audio.place();
    this.renderer.fx.sparks(next.x * CELL, next.y * CELL, 10, '#7ff5e4');
    if (this.tinkers === 0) {
      this.tinkerMode = false;
      this.selected = -1;
    } else if (this.tinkers === 1) this.audio.heart();
  }
  toggleSpeed(): void {
    this.speed = this.speed === 1 ? 2 : 1;
  }
  slowOwned(): boolean {
    return this.level.id !== DAILY_ID && slowSeconds(this.save) > 0;
  }
  slowReady(): boolean {
    return this.time - this.slowAt > SLOW_COOLDOWN;
  }
  slowPour(): void {
    if (!this.slowReady()) return;
    this.slowAt = this.time;
    this.slowUntil = this.time + slowSeconds(this.save);
  }

  private key(e: KeyboardEvent): void {
    const typing = (e.target as HTMLElement).tagName === 'INPUT';
    if (typing || this.adPaused) return;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    this.audio.unlock();
    const k = e.key.toLowerCase();
    if (k === 'escape' || k === 'p') {
      if (this.ui.modal) this.closeMenu();
      else this.pause();
      return;
    }
    if (k === 'm') return this.toggleMute();
    if (k === '`' && this.dev) {
      if (!this.ui.modal && (this.mode === 'build' || this.mode === 'run')) this.openMenu();
      this.screens.devStars();
      return;
    }
    if (this.ui.modal) {
      if (k === 'r' && this.mode === 'result') this.retry();
      else if ((k === ' ' || k === 'enter') && this.mode === 'result') document.querySelector<HTMLElement>('#next')?.click();
      return;
    }
    if (this.mode === 'title') {
      if (k === ' ' || k === 'enter') this.startNext();
    } else if (this.mode === 'build') {
      if (k === ' ') this.pour();
      else if (k === 'r' || k === 'e') this.rotateSelected(e.shiftKey ? -1 : 1);
      else if (k === 'q') this.rotateSelected(-1);
      else if (k === 'delete' || k === 'backspace' || k === 'x') this.removeSelected();
      else if (k === 'z') this.undoLast();
    } else if (this.mode === 'run') {
      if (k === 't' || k === ' ') this.toggleTinker();
      else if (k === 'f') this.toggleSpeed();
      else if (k === 'r') {
        if (this.tinkerMode && this.selected >= 0) this.rotateSelected(e.shiftKey ? -1 : 1);
        else this.backToBuild();
      } else if (this.tinkerMode && k.startsWith('arrow'))
        this.nudge(k === 'arrowleft' ? -1 : k === 'arrowright' ? 1 : 0, k === 'arrowup' ? -1 : k === 'arrowdown' ? 1 : 0);
    }
  }

  // ------------------------------------------------------------------ frame

  private insets(): Insets {
    const s = getComputedStyle(document.querySelector('#probe')!);
    const n = (v: string): number => parseFloat(v) || 0;
    return { t: n(s.paddingTop), r: n(s.paddingRight), b: n(s.paddingBottom), l: n(s.paddingLeft) };
  }

  resize(): void {
    const w = innerWidth;
    const h = innerHeight;
    const set = this.save.settings;
    this.lay = computeLayout(w, h, this.insets(), set.scale, this.mode === 'title' ? 6 : this.inventory().length);
    if (this.mode === 'title') {
      // no tray or buttons on the title: the machine may use the whole screen
      const head = Math.min(h * 0.17, w * 0.2) + 8;
      const s = Math.min((w * 1.02) / 664, (h - head - 6) / 760);
      const oy = head + 20 * s + Math.max(0, (h - head - 760 * s) * 0.4);
      Object.assign(this.lay, { scale: s, ox: (w - 624 * s) / 2, oy });
      document.documentElement.style.setProperty('--mid', oy + 351 * s + 'px');
    }
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.renderer.low = set.low;
    this.renderer.setView({ w, h, dpr, scale: this.lay.scale, ox: this.lay.ox, oy: this.lay.oy }, set.marks);
    this.ui.layout(this.lay, this.lay.u, h < 480);
    if (this.level !== DEMO) {
      const l = this.level;
      this.ui.setTitle(
        l.id === DAILY_ID ? t('daily') : `${l.id}. ${l.name}`,
        t(this.lay.topL.w < 270 * set.scale ? 'orderShort' : l.bins.length === 1 ? 'order1' : 'order', { b: l.bins.length, m: totalOf(l), p: budgetOf(l) }),
      );
    }
  }

  private timeScale(): number {
    if (this.tinkerMode) return 0.12;
    if (this.stampSlow > 0) return 0.3;
    return this.time < this.slowUntil ? 0.5 : this.speed;
  }

  frame(now: number): void {
    const dt = this.last ? Math.min(MAX_FRAME_DT, (now - this.last) / 1000) : 0;
    this.last = now;
    if (this.adPaused) return;
    this.time += dt;
    const m = this.machine;
    const live = this.mode === 'title' || (this.mode === 'run' && !this.paused);
    if (m && live && !m.over) {
      this.acc += dt * (this.mode === 'title' ? 1 : this.timeScale());
      while (this.acc >= FIXED_DT) {
        this.acc -= FIXED_DT;
        m.step();
        this.react(m);
        if (m.over) {
          this.acc = 0;
          break;
        }
      }
    }
    this.stampSlow = Math.max(0, this.stampSlow - dt);
    if (this.mode === 'run' && m?.over && !this.paused) {
      // short either way: after a miss the player should be back at the machine quickly
      if (this.endTimer < 0) this.endTimer = m.jammed ? 1.3 : 0.9;
      else if ((this.endTimer -= dt) <= 0) {
        this.endTimer = -1;
        this.finish();
      }
    }
    const running = live && !!m && !m.over;
    this.gearSpeed += ((running ? (this.tinkerMode ? 0.15 : this.mode === 'run' ? 1.5 * this.speed : 1.2) : 0.12) - this.gearSpeed) * Math.min(1, dt * 4);
    this.gear += this.gearSpeed * dt;
    for (const a of [this.binPunch, this.kicks]) for (let i = 0; i < a.length; i++) a[i] = Math.max(0, (a[i] || 0) - dt * 5);
    this.renderer.fx.update(dt * (this.paused ? 0 : 1));
    this.audio.tickMusic();
    this.hudFrame();
    const d = this.drag;
    this.renderer.draw({
      level: this.level,
      machine: m,
      parts: d && d.moved && d.from >= 0 ? this.parts.filter((_, i) => i !== d.from) : this.parts,
      alpha: m && !m.over ? Math.min(1, this.acc / FIXED_DT) : 1,
      time: this.time,
      running,
      selected: d?.moved ? -1 : this.selected,
      ghost: d?.moved ? { part: d.part, ok: d.ok, lift: 0 } : null,
      hints: this.mode === 'build' ? this.hintParts() : [],
      zone: this.mode === 'build' ? (this.hintZone() ?? this.dropZone()) : null,
      diag: this.mode === 'build' || this.mode === 'result' ? this.diag : null,
      grid: this.mode === 'build' && (!!d?.moved || !!this.armed),
      tinker: this.tinkerMode,
      binPunch: this.binPunch,
      kicks: this.kicks,
      gear: this.gear,
    });
  }

  /** Level 1, very first pour: the wide area under the marbles where either part works. */
  private dropZone(): Zone | null {
    if (this.level.id !== 1 || this.save.stars[1] || this.parts.length) return null;
    const x = this.level.hoppers[0].x;
    return { col: 0, row: 0, x: (x - 2) * CELL, y: 6 * CELL, w: 4 * CELL, h: 13 * CELL };
  }

  private hudFrame(): void {
    if (this.mode === 'title' || this.mode === 'result') {
      this.ui.note('', '', 0);
      return;
    }
    const ui = this.ui;
    const m = this.machine;
    ui.stats(m ? m.elapsed : 0, this.level.time, m ? m.sorted / m.total : 0);
    ui.combo(m && !m.over && !this.tinkerMode ? m.combo : 0);
    const building = this.mode === 'build';
    const hint = this.hints ? this.hintFocus() : null;
    const spot = hint ? partKey(hint) : this.dropZone() ? (Math.floor(this.time) % 2 ? 'funnel' : 'ramp') : '';
    ui.tray(this.inventory(), this.armed, building && !this.drag ? spot : '', this.lay.cell);
    const calm = building && !this.drag?.moved && !this.paused && !this.ui.modal;
    // the sentences step down when the hint talks about the top of the board, so they do not cover it
    const focus = this.hints && this.hints < HINT_STAGES ? this.hintFocus() : null;
    ui.note(calm && this.diagNote ? this.diagText : '', calm ? this.hintNote() : '', focus && zoneOf(focus).row === 0 ? this.lay.board.y + 310 * this.lay.scale : this.lay.board.y + 96 * this.lay.scale);
    ui.actions();
    const p = this.parts[this.selected];
    if (p && !this.drag?.moved && !this.paused && (building || this.tinkerMode)) {
      const [x, y] = this.toScreen(p.x * CELL, p.y * CELL);
      const off = 58 * this.lay.scale + 8;
      const above = p.y > 19;
      ui.tools({ x, y: above ? y - off - 46 * this.lay.u : y + off, tinker: !building, rotate: PARTS[p.t].rot !== 'none' }, this.lay.board);
    } else ui.tools(null, this.lay.board);
    this.coach();
  }

  /** Pointing hand and the one-line tips. */
  private coach(): void {
    const ui = this.ui;
    const b = this.lay.board;
    const cx = b.x + b.w / 2;
    if (this.ui.modal) {
      ui.hand(null);
      ui.tip('');
      return;
    }
    if (this.tinkerMode) {
      ui.hand(null);
      ui.tip(this.selected < 0 ? t('tapPart') : '', cx, b.y + 96 * this.lay.scale);
      return;
    }
    if (this.mode !== 'build') {
      ui.hand(null);
      ui.tip('');
      return;
    }
    if (this.dropZone() && !this.drag && !this.armed) {
      // the hand shows the gesture, not an answer: anywhere in the lit area works, with either part
      const src = document.querySelector('.item.spot')?.getBoundingClientRect();
      if (src) {
        const [tx, ty] = this.toScreen(this.level.hoppers[0].x * CELL, 13 * CELL);
        const k = (this.time % 2) / 2;
        const e = k < 0.2 ? 0 : k > 0.75 ? 1 : ((k - 0.2) / 0.55) ** 2 * (3 - (2 * (k - 0.2)) / 0.55);
        const sx = src.x + src.width / 2;
        const sy = src.y + src.height / 2;
        ui.hand({ x: sx + (tx - sx) * e, y: sy + (ty - sy) * e, press: k > 0.1 && k < 0.82 });
        ui.tip(t('dropHere'), cx, b.y + b.h * 0.72);
        return;
      }
    }
    if (this.level.id === 1 && this.parts.length && !this.save.stars[1]) {
      const r = document.querySelector('#pour')?.getBoundingClientRect();
      if (r) ui.hand({ x: r.x + r.width * 0.72, y: r.y + r.height * 0.45 + Math.sin(this.time * 7) * 6, press: false });
      ui.tip(t('tapPour'), cx, b.y + b.h * 0.5);
      return;
    }
    ui.hand(null);
    // the note about the last miss or the hint sits in the same place
    if ((this.diagNote && this.diagText) || this.hints) ui.tip('');
    else if (this.level.id === 2 && !this.parts.length && !this.save.stars[2])
      ui.tip(t('twoBins'), cx, b.y + 110 * this.lay.scale);
    else if (this.armed) ui.tip(t('pickPlace'), cx, b.y + 110 * this.lay.scale);
    else if (this.level.id <= 4 && this.selected >= 0 && !this.drag && this.parts.length < 3) ui.tip(t('rotate'), cx, b.y + 110 * this.lay.scale);
    else if (this.level.id > 2 && !this.parts.length && this.time < this.introUntil)
      ui.tip(this.level.id === DAILY_ID ? t('daily') : tk('ch' + this.level.ch), cx, b.y + 110 * this.lay.scale);
    else ui.tip('');
  }

  /** Turn simulation events into sound, particles and slow motion. */
  private react(m: Machine): void {
    const fx = this.renderer.fx;
    const title = this.mode === 'title';
    const low = this.save.settings.low;
    for (const e of m.events) {
      switch (e.k) {
        case 'hit':
          if (e.part >= 0 && e.v > 130) this.kicks[e.part] = Math.min(1, e.v / 320);
          if (e.v > 190 && !low) fx.sparks(e.x, e.y + (e.s === 'marble' ? 0 : 8), e.s === 'bumper' || e.s === 'tramp' ? 7 : 3);
          if (!title) this.audio.hit(e.s, e.v);
          break;
        case 'sorted': {
          this.binPunch[e.bin] = 1;
          const b = this.level.bins[e.bin];
          const x = (b.x + b.w / 2) * CELL;
          const n = m.binCount[e.bin];
          if (!title) this.audio.sorted(e.combo);
          if (n % 10 === 0) {
            fx.ring(x, 664, 74);
            fx.sparks(x, 655, 10, MARBLE[e.color].light, 210);
            if (!title) this.audio.ring();
          }
          if (e.award && !title) fx.text(x, 616, '+' + e.award, '#ffe27a', 22);
          if (!title && n === b.n) fx.confetti(x, 640, 12, 300);
          break;
        }
        case 'spill':
          if (title) break;
          fx.spill(e.x, e.y, e.color);
          fx.dust(e.x, Math.min(e.y, 690), 4);
          if (e.lostCombo >= 5) fx.text(e.x, 590, '×', '#ff8a7a', 30);
          this.audio.wrong();
          break;
        case 'rescue':
          fx.ring(e.x, Math.min(e.y, 660), 50, '#7ff5e4');
          this.audio.ring();
          break;
        case 'convert':
          fx.ring(e.x, e.y, 20, MARBLE[e.color].base, 0.3);
          break;
        case 'prism':
          fx.sparks(e.x, e.y, 6, '#ffffff', 170);
          break;
        case 'save':
          this.savesThisRun++;
          this.save.stats.saves++;
          fx.stamp(t('savestamp'), '#0f8f80', 312, 300, 100, 1.1);
          fx.focus = 1;
          fx.shake = 0.5;
          this.stampSlow = 0.4;
          this.audio.save();
          break;
        case 'end':
          if (e.jam) {
            const rest = m.queues.flat();
            fx.flood(rest.length ? rest : m.world.marbles.map((b) => b.color).concat(0), 46);
            fx.shake = 1.3;
            for (const p of this.parts) fx.dust(p.x * CELL, p.y * CELL, 3, 'rgba(90,70,60,.8)');
            fx.stamp(t('fail'), '#c2410c', 312, 300, 88, 2);
            this.audio.motorOn(false);
            this.audio.fail();
          } else if (m.sorted === m.total) {
            fx.stamp(t('perfect'), '#b45309', 312, 300, 66, 1.2);
            fx.confetti(120, 600, 45, 620);
            fx.confetti(504, 600, 45, 620);
            this.audio.perfect();
          }
          break;
        default:
          break;
      }
    }
    m.events.length = 0;
  }

  /** Small surface for automated tests, reached with ?e2e. */
  debug(): Record<string, unknown> {
    return {
      state: () => ({
        mode: this.mode, level: this.level.id, parts: this.parts, tinkers: this.tinkers, tinkerMode: this.tinkerMode, paused: this.paused,
        sorted: this.machine?.sorted ?? 0, spilled: this.machine?.spilled ?? 0, total: this.machine?.total ?? 0, over: this.machine?.over ?? false,
        stars: this.lastResult?.stars ?? null, rate: this.lastResult?.rate ?? null, layout: this.lay, sol: this.level.sol, saves: this.savesThisRun,
        marbles: this.machine?.world.marbles.length ?? 0,
      }),
      toScreen: (x: number, y: number) => this.toScreen(x, y),
      solve: () => {
        this.parts = this.level.sol.map(unpack);
      },
      go: (id: number) => {
        for (let i = 1; i < id; i++) this.save.stars[i] ??= 1;
        this.startLevel(id);
      },
      setParts: (p: Part[]) => {
        this.parts = p;
      },
      advance: (frames: number) => {
        for (let i = 0; i < frames && this.machine && !this.machine.over; i++) {
          this.machine.step();
          this.react(this.machine);
        }
      },
      save: () => this.save,
      hintParts: () => this.hintParts(),
      hintStage: () => this.hints,
      diag: () => this.diag,
      starSummary: () => this.starSummary(),
      freeTinker: () => this.freeTinker,
      runPost: () => this.runPost,
      openDaily: () => {
        for (let i = 1; i <= 9; i++) this.save.stars[i] ??= 1;
        this.screens.daily();
      },
    };
  }
}

const same = (a: Part, b: Part): boolean => a.t === b.t && a.c === b.c && a.x === b.x && a.y === b.y && a.r === b.r;
