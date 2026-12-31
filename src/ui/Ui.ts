import { clock, fmt, t } from '../core/i18n';
import type { Game } from '../game/Game';
import { liveStreak, nextThreeGoal, packs } from '../game/Meta';
import { parseKey } from '../game/types';
import { sdk } from '../sdk/CrazyGames';
import { ICON } from './icons';
import { Layout, Rect } from './layout';

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T => root.querySelector(sel) as T;

export function el(html: string): HTMLElement {
  const d = document.createElement('template');
  d.innerHTML = html.trim();
  return d.content.firstElementChild as HTMLElement;
}

const place = (e: HTMLElement, r: Rect): void => {
  e.style.left = r.x + 'px';
  e.style.top = r.y + 'px';
  e.style.width = r.w + 'px';
  e.style.height = r.h + 'px';
};

/** The DOM layer over the canvas: HUD blocks, part tools, hints and modal sheets. */
export class Ui {
  readonly root = $('#ui');
  readonly hud: HTMLElement;
  private blocks: Record<'topL' | 'topR' | 'tray' | 'actions', HTMLElement>;
  private trayKey = '';
  private actKey = '';
  private texts = new Map<string, string>();
  private toastTimer = 0;
  modal: HTMLElement | null = null;

  constructor(private game: Game) {
    this.root.innerHTML = `
      <svg width="0" height="0" style="position:absolute"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2a8"/><stop offset=".5" stop-color="#ffc933"/><stop offset="1" stop-color="#e58a12"/></linearGradient></defs></svg>
      <div id="hud" class="hidden">
        <div id="topL" class="block"><button class="btn sq" id="pause" aria-label="Pause">${ICON.pause}</button><div id="title" class="card"><b></b><span></span></div></div>
        <div id="topR" class="block"><div id="stats" class="card"><div id="clock">0:00</div><div id="rate"><div id="bar"><i></i><u style="left:75%"></u><u style="left:90%"></u></div><div id="rateText">0%</div></div></div><button class="btn sq" id="mute" aria-label="Sound"></button></div>
        <div id="tray" class="block card"><div class="grid"></div></div>
        <div id="actions" class="block"></div>
        <div id="combo"></div>
        <div id="tools" class="hidden"></div>
        <div id="tip" class="hidden"></div>
        <div id="note" class="hidden" role="status"><p id="note-loss"></p><p id="note-hint"></p></div>
        <div id="hand" class="hidden">${ICON.hand}</div>
      </div>
      <div id="titleScreen" class="hidden"></div>
      <div id="sheets"></div>`;
    this.hud = $('#hud');
    this.blocks = { topL: $('#topL'), topR: $('#topR'), tray: $('#tray'), actions: $('#actions') };
    $('#pause').setAttribute('aria-label', t('pause'));
    $('#mute').setAttribute('aria-label', t('sound'));
    $('#pause').onclick = () => game.pause();
    $('#mute').onclick = () => game.toggleMute();
    // a mouse click must not leave focus on a button, or Space would press it again
    this.root.addEventListener('pointerup', () => setTimeout(() => (document.activeElement as HTMLElement | null)?.tagName === 'BUTTON' && (document.activeElement as HTMLElement).blur()));
    this.root.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) game.audio.click();
    });
  }

  layout(l: Layout, u: number, small: boolean): void {
    document.documentElement.style.setProperty('--u', String(u));
    this.root.className = l.mode + (small ? ' small' : '');
    place(this.blocks.topL, l.topL);
    place(this.blocks.topR, l.topR);
    place(this.blocks.tray, l.tray);
    place(this.blocks.actions, l.actions);
    $('#tray .grid').style.gridTemplateColumns = `repeat(${l.cols}, ${l.cell}px)`;
    // the combo badge stays off the machine: beside it, or in the gap above it on tall phones
    const gap = l.board.y - (l.topL.y + l.topL.h);
    const land = l.mode === 'land';
    $('#combo').style.left = (land ? l.topR.x + l.topR.w / 2 : l.board.x + l.board.w / 2) + 'px';
    $('#combo').style.top = (land ? l.topR.y + l.topR.h + (small ? 8 : 20) : gap > 44 ? l.board.y - gap / 2 - 21 : l.board.y + 90 * l.scale) + 'px';
    this.trayKey = '';
    this.actKey = '';
    const note = $('#note');
    note.style.left = l.board.x + l.board.w / 2 + 'px';
    note.style.width = Math.max(200, l.board.w - 24) + 'px';
    // the card width changed: fit the clock and percentage again
    this.texts.delete('#clock');
    this.texts.delete('#rateText');
  }

  private text(sel: string, v: string): void {
    if (this.texts.get(sel) === v) return;
    this.texts.set(sel, v);
    $(sel).textContent = v;
  }

  setTitle(a: string, b: string): void {
    this.text('#title b', a);
    this.text('#title span', b);
    // long names and long languages shrink instead of being cut
    fit($('#title b'));
    fit($('#title span'));
  }

  /** What went wrong last time (✕) and the current hint (bulb), over the top of the machine. */
  note(loss: string, hint: string, top: number): void {
    $('#note').classList.toggle('hidden', !loss && !hint);
    $('#note').style.top = top + 'px';
    for (const [sel, mark, v] of [['#note-loss', '✕ ', loss], ['#note-hint', '💡 ', hint]] as const) {
      $(sel).classList.toggle('hidden', !v);
      if (v) this.text(sel, mark + v);
    }
  }

  stats(seconds: number, target: number, rate: number): void {
    const c = clock(seconds) + ' / ' + clock(target);
    const grew = c.length !== (this.texts.get('#clock') ?? '').length;
    this.text('#clock', c);
    // "10:00 / 12:30" is wider than "0:00 / 1:30": shrink it to the card instead of running out of it
    if (grew) fit($('#clock'));
    const p = Math.floor(rate * 100) + '%';
    if (this.texts.get('#rateText') !== p) $('#bar i').style.width = rate * 100 + '%';
    if (p.length !== (this.texts.get('#rateText') ?? '').length) {
      this.text('#rateText', p);
      fit($('#rateText'));
    } else this.text('#rateText', p);
  }

  muteIcon(muted: boolean): void {
    $('#mute').innerHTML = muted ? ICON.mute : ICON.sound;
    $('#mute').setAttribute('aria-pressed', String(muted));
  }

  combo(n: number): void {
    const e = $('#combo');
    const on = n >= 5;
    e.classList.toggle('on', on);
    if (!on) return;
    const s = `${t('combo').toUpperCase()} ×${Math.floor(n / 5) + 1}`;
    if (this.texts.get('#combo') === s) return;
    this.text('#combo', s);
    e.classList.remove('pop');
    void e.offsetWidth;
    e.classList.add('pop');
  }

  tray(items: { key: string; left: number }[], armed: string, spot: string, cell: number): void {
    const key = JSON.stringify([items, armed, spot, cell]);
    if (key === this.trayKey) return;
    this.trayKey = key;
    const grid = $('#tray .grid');
    grid.replaceChildren(
      ...items.map((it) => {
        const b = document.createElement('button');
        b.className = 'item' + (it.left ? '' : ' none') + (it.key === armed ? ' armed' : '') + (it.key === spot ? ' spot' : '');
        b.dataset.part = it.key;
        b.setAttribute('aria-label', `${t(parseKey(it.key).t)} ×${it.left}`);
        b.title = t(parseKey(it.key).t);
        b.style.width = b.style.height = cell + 'px';
        const c = document.createElement('canvas');
        c.style.width = c.style.height = cell - 6 + 'px';
        this.game.renderer.icon(c, parseKey(it.key), cell - 6);
        b.append(c, el(`<span class="badge">${it.left}</span>`));
        b.onpointerdown = (e) => {
          e.preventDefault();
          this.game.audio.unlock();
          this.game.grabFromTray(it.key, e);
        };
        return b;
      }),
    );
  }

  /** Rebuilds the action block only when something it shows has changed. */
  actions(): void {
    const g = this.game;
    const run = g.mode === 'run';
    const s = run
      ? { run, tinkers: g.tinkers, on: g.tinkerMode, fast: g.speed, slow: g.slowReady(), over: !!g.machine?.over }
      : { run, n: g.parts.length, undo: g.undo.length > 0, hint: g.hintAvailable(), stage: g.hintStage(), extra: g.extraAvailable(), ad: g.adHintOffered(), wait: g.adHintWait(), can: sdk.canReward };
    const key = JSON.stringify(s);
    if (key === this.actKey) return;
    this.actKey = key;
    const box = this.blocks.actions;
    box.replaceChildren();
    const row = el('<div class="row"></div>');
    const add = (id: string, icon: string, label: string, fn: () => void, o: { cls?: string; off?: boolean; badge?: string } = {}): void => {
      const b = el(`<button class="btn sq ${o.cls ?? ''}" id="${id}" aria-label="${label}" title="${label}">${icon}${o.badge ? `<span class="badge">${o.badge}</span>` : ''}</button>`) as HTMLButtonElement;
      b.disabled = !!o.off;
      b.onclick = fn;
      row.append(b);
    };
    let main: HTMLButtonElement;
    if (!run) {
      add('undo', ICON.undo, t('undo'), () => g.undoLast(), { off: !g.undo.length });
      add('clear', ICON.trash, t('clear'), () => g.clearParts(), { off: !g.parts.length });
      // the badge says what is left to win after taking the hint
      const cap = '★'.repeat(g.nextHintCap());
      if (g.hintAvailable()) add('hint', ICON.bulb, t('hintCost', { s: cap }), () => g.showHint(), { cls: 'teal', badge: cap });
      if (g.extraAvailable()) add('extra', ICON.plus, t('parts2'), () => g.offerParts(), { cls: 'green' });
      if (g.adHintOffered()) {
        const wait = g.adHintWait();
        // without an ad the button looks dimmed but still answers with a note
        add('adhint', ICON.video, `${t('hintAd')} · ${t('hintCost', { s: cap })}`, () => void g.adHint(), { cls: sdk.canReward ? 'teal' : 'noad', off: wait > 0, badge: wait ? wait + 's' : 'AD' });
      }
      main = el(`<button class="btn hot main${g.parts.length ? ' pulse' : ''}" id="pour">${ICON.play}${t('pour')}</button>`) as HTMLButtonElement;
      main.disabled = !g.parts.length;
      main.onclick = () => g.pour();
    } else {
      add('stop', ICON.undo, t('restart'), () => g.backToBuild());
      add('speed', ICON.fast, '2×', () => g.toggleSpeed(), { cls: g.speed > 1 ? 'teal' : '', badge: g.speed + '×' });
      if (g.slowOwned()) add('slowpour', ICON.snail, t('u_slow'), () => g.slowPour(), { off: !g.slowReady() });
      main = g.tinkerMode
        ? (el(`<button class="btn green main" id="tinker">${ICON.play}${t('resume')}</button>`) as HTMLButtonElement)
        : (el(`<button class="btn teal main" id="tinker">${ICON.wrench}${t('tinker')}<span class="badge">${g.tinkers || '+'}</span></button>`) as HTMLButtonElement);
      main.onclick = () => g.toggleTinker();
    }
    box.append(row, main);
  }

  tools(show: null | { x: number; y: number; tinker: boolean; rotate: boolean }, bounds: Rect): void {
    const e = $('#tools');
    e.classList.toggle('hidden', !show);
    if (!show) return;
    const kind = (show.tinker ? 't' : 'b') + (show.rotate ? 'r' : '');
    if (e.dataset.kind !== kind) {
      e.dataset.kind = kind;
      e.replaceChildren();
      const names: Record<string, string> = { 'rot-ccw': t('rotLeft'), 'rot-cw': t('rotRight'), 'move-l': t('moveL'), 'move-r': t('moveR'), 'move-u': t('moveU'), 'move-d': t('moveD'), remove: t('remove') };
      const add = (id: string, icon: string, cls: string, fn: () => void): void => {
        const b = el(`<button class="btn ${cls}" id="${id}" aria-label="${names[id]}">${icon}</button>`);
        b.onclick = fn;
        e.append(b);
      };
      const g = this.game;
      if (show.rotate) {
        add('rot-ccw', ICON.ccw, 'teal', () => g.rotateSelected(-1));
        add('rot-cw', ICON.cw, 'teal', () => g.rotateSelected(1));
      }
      if (show.tinker) {
        add('move-l', ICON.left, '', () => g.nudge(-1, 0));
        add('move-r', ICON.right, '', () => g.nudge(1, 0));
        add('move-u', ICON.up, '', () => g.nudge(0, -1));
        add('move-d', ICON.down, '', () => g.nudge(0, 1));
      } else add('remove', ICON.trash, '', () => g.removeSelected());
    }
    const half = e.offsetWidth / 2;
    e.style.left = Math.max(bounds.x + half, Math.min(bounds.x + bounds.w - half, show.x)) + 'px';
    e.style.top = Math.max(bounds.y, Math.min(bounds.y + bounds.h - e.offsetHeight, show.y)) + 'px';
  }

  tip(text: string, x = 0, y = 0): void {
    const e = $('#tip');
    e.classList.toggle('hidden', !text);
    if (!text) return;
    this.text('#tip', text);
    const half = e.offsetWidth / 2 + 4;
    e.style.left = Math.max(half, Math.min(innerWidth - half, x)) + 'px';
    e.style.top = y + 'px';
  }

  hand(p: { x: number; y: number; press: boolean } | null): void {
    const e = $('#hand');
    e.classList.toggle('hidden', !p);
    if (!p) return;
    e.style.left = p.x + 'px';
    e.style.top = p.y + 'px';
    e.style.transform = p.press ? 'scale(.86)' : '';
  }

  toast(text: string): void {
    $('#toast')?.remove();
    const e = el('<div id="toast" role="status"></div>');
    e.textContent = text;
    this.root.append(e);
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => e.remove(), 1800);
  }

  wait(on: boolean): void {
    $('#wait')?.remove();
    if (on) this.root.append(el('<div id="wait"><div class="spin"></div></div>'));
  }

  open(sheet: HTMLElement, wide = false): HTMLElement {
    this.close();
    const m = el('<div class="modal"></div>');
    sheet.classList.add('sheet');
    if (wide) sheet.classList.add('wide');
    m.append(sheet);
    $('#sheets').append(m);
    this.modal = m;
    return sheet;
  }
  close(): void {
    this.modal?.remove();
    this.modal = null;
  }

  title(show: boolean, daily: boolean, menu: boolean): void {
    const e = $('#titleScreen');
    e.classList.toggle('hidden', !show);
    if (!show) return;
    e.innerHTML = `<div class="logo"><b>MARBLEWORKS</b><span>${t('tagline')}</span></div><button class="btn hot pulse" id="build">${t('build')}</button><div id="corner"></div>`;
    $('#build').onclick = () => this.game.startNext();
    if (menu) this.goals(e, daily);
    const c = $('#corner');
    const add = (id: string, icon: string, label: string, fn: () => void): void => {
      const b = el(`<button class="btn" id="${id}" aria-label="${label}">${icon}${label}</button>`);
      b.onclick = fn;
      c.append(b);
    };
    if (menu) {
      add('m-levels', ICON.grid, t('levels'), () => this.game.screens.levels());
      if (daily) add('m-daily', ICON.sun, t('daily'), () => this.game.screens.daily());
      add('m-workshop', ICON.wrench, t('workshop'), () => this.game.screens.workshop());
    }
    const s = el(`<button class="btn sq" id="m-settings" aria-label="${t('settings')}">${ICON.gear}</button>`);
    s.onclick = () => this.game.screens.settings();
    c.append(s);
  }

  /** Why to come back: today's puzzle, the next three-star reward and the pack in progress. */
  private goals(title: HTMLElement, dailyOpen: boolean): void {
    const g = this.game;
    const save = g.save;
    const card = el('<div id="goals" class="card"></div>');
    const line = (id: string, text: string, fn: () => void): void => {
      const b = el(`<button id="${id}"></button>`);
      b.textContent = text;
      b.onclick = fn;
      card.append(b);
    };
    const done = save.daily.claimed === g.today();
    const streak = liveStreak(save.daily, g.today(), g.yesterday());
    line(
      'goal-daily',
      '☀ ' + (!dailyOpen ? t('goalDailyLock') : done ? t('goalDailyDone', { n: streak }) : streak ? t('goalDailyStreak', { n: streak }) : t('goalDaily')),
      () => (dailyOpen ? g.screens.daily() : g.screens.levels()),
    );
    const three = nextThreeGoal(save);
    if (three) line('goal-three', t('threeGoal', { a: three.have, b: three.goal, n: three.need, c: three.coins }), () => g.screens.levels());
    const pack = packs(save).find((p) => p.stars < p.goal);
    if (pack) line('goal-pack', t('goalPack', { n: pack.ch, a: pack.stars, b: pack.goal }), () => g.screens.levels());
    title.append(card);
  }
}

export const coins = (n: number): string => `<span class="purse"><i class="coin"></i> ${fmt(n)}</span>`;
export const starRow = (n: number): string =>
  `<div class="stars">${[0, 1, 2]
    .map(
      (i) =>
        `<svg class="star" data-on="${i < n ? 1 : 0}" viewBox="0 0 24 24"><path stroke-linejoin="round" d="M12 2l3 6.600 7.200.800-5.400 4.800 1.600 7.100L12 17.700l-6.400 3.600 1.600-7.100L1.800 9.400 9 8.600z"/></svg>`,
    )
    .join('')}</div>`;

/** Shrinks an element's text so that it fits its own box (the CSS size is the largest it gets). */
function fit(e: HTMLElement): void {
  e.style.fontSize = '';
  if (!e.clientWidth) return;
  const k = e.clientWidth / e.scrollWidth;
  if (k < 1) e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * k * 0.97 + 'px';
}
