import { fmt, partInfo, partName, t, tk } from '../core/i18n';
import { cleanNick, loadNick, NICK_MAX, placeOf, storeNick } from '../core/leaderboard';
import { decodeBlueprint } from '../game/Blueprint';
import type { Game } from '../game/Game';
import type { Diagnosis } from '../game/Diagnosis';
import { LEVELS } from '../game/Levels';
import { claimRewards, liveStreak, nextThreeGoal, PACK_CLEAR_COINS, PACK_STARS_COINS, packs, Reward } from '../game/Meta';
import { PART_TYPES, PARTS } from '../game/Parts';
import { RunResult } from '../game/Scoring';
import type { LevelDef, Part } from '../game/types';
import { gallerySlots, lvl, nextCost, rankOf, RANKS, totalStars, UPGRADE_IDS, UPGRADES } from '../game/Upgrades';
import { sdk } from '../sdk/CrazyGames';
import { ICON } from './icons';
import { $, coins, el, starRow } from './Ui';

/** Modal sheets: result, pause, level map, daily, workshop and ad offers. */
export class Screens {
  constructor(private g: Game) {}

  private sheet(html: string, wide = false): HTMLElement {
    return this.g.ui.open(el(`<div>${html}</div>`), wide);
  }
  private head(title: string): string {
    return `<div class="head"><h2>${title}</h2>${coins(this.g.save.coins)}<button class="btn sq" data-close aria-label="${t('close')}">${ICON.close}</button></div>`;
  }
  private closable(s: HTMLElement): void {
    $('[data-close]', s).onclick = () => this.g.closeMenu();
  }

  result(
    r: RunResult,
    o: {
      jam: boolean; earned: number; best: boolean; slate: boolean; canSave: boolean; last: boolean; assist?: boolean; daily?: boolean;
      /** most stars this run could earn (3 = no hint used) */
      cap: number;
      hintTip: boolean;
      rewards: Reward[];
      nextThree: ReturnType<typeof nextThreeGoal>;
      why: { level: LevelDef; parts: Part[]; diag: Diagnosis; text: string; sorted: number; total: number } | null;
    },
  ): void {
    const g = this.g;
    const win = r.stars > 0;
    const title = !win ? (o.jam ? t('fail') : t('almost')) : r.perfect ? t('perfect') : r.stars >= 2 ? t('great') : t('good');
    const rows: [string, string][] = [
      [t('sorted'), Math.floor(r.rate * 100) + '%'],
      [t('combo'), '+' + fmt(r.comboBonus)],
      [t('parts'), '+' + fmt(r.partBonus)],
      [t('time'), '+' + fmt(r.timeBonus)],
    ];
    const tally = `<div class="tally">${rows.map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('')}
        <span class="big">${t('score')}${o.best ? ` <small style="color:#0f8f80">${t('newbest')}</small>` : ''}</span><b class="big" id="score">${fmt(r.score)}</b></div>`;
    const why = o.why
      ? `<div class="why" id="why"><canvas class="map" role="img" aria-label="${t('mapLabel')}"></canvas><div>
          <p class="bad">✕ <span id="why-text"></span></p><p class="good">✓ ${t('okLine', { n: o.why.sorted, m: o.why.total })}</p><p class="legend">${t('legend')}</p></div></div>`
      : '';
    const notes = [
      o.cap < 3 && win ? t('hintCap', { s: '★'.repeat(o.cap) }) : '',
      ...o.rewards.map((x) => t(x.kind === 'packClear' ? 'rewardPackClear' : x.kind === 'packStars' ? 'rewardPackStars' : 'rewardThree', { n: x.n, c: x.coins })),
      win && o.nextThree ? t('threeGoal', { a: o.nextThree.have, b: o.nextThree.goal, n: o.nextThree.need, c: o.nextThree.coins }) : '',
      // first clear: plant the two return reasons (pack progress, daily unlock) while
      // motivation is highest; the title goals card is not on the first-session path
      ...(win && g.level.id === 1
        ? [t('goalPack', { n: 1, a: packs(g.save)[0].stars, b: packs(g.save)[0].goal }), '☀ ' + t('goalDailyLock')]
        : []),
    ].filter(Boolean);
    const s = this.sheet(`
      <h2>${title}</h2>${starRow(r.stars)}
      ${win ? tally : why}
      ${notes.length ? `<div class="notes" id="notes">${notes.map((n) => `<p>${n}</p>`).join('')}</div>` : ''}
      <p>${coins(g.save.coins)} &nbsp;<b style="color:#0f8f80">+${fmt(o.earned)}</b>${!win && o.hintTip ? ` &nbsp;·&nbsp; ${t('failTip')}` : ''}</p>
      <div class="row2"></div>`, !win && !!o.why);
    s.dataset.stars = String(r.stars);
    s.id = 'result';
    s.classList.toggle('miss', !win);
    if (o.why) {
      $('#why-text', s).textContent = o.why.text;
      g.renderer.thumb($<HTMLCanvasElement>('canvas.map', s), o.why.level, o.why.parts, o.why.diag);
    }
    const row = $('.row2', s);
    const btn = (id: string, cls: string, html: string, fn: () => void): HTMLButtonElement => {
      const b = el(`<button class="btn ${cls}" id="${id}">${html}</button>`) as HTMLButtonElement;
      b.onclick = fn;
      row.append(b);
      return b;
    };
    // after a miss: one tap back to the same machine, with the marks on it
    btn('retry', win ? '' : 'hot', win ? t('retry') : `${ICON.wrench}${t('fix')}`, () => g.retry());
    if (win) {
      if (g.level.id > 0) btn('next', 'green', o.last ? t('menu') : t('next'), () => (o.last ? g.toTitle() : g.next()));
      else btn('menu', 'green', t('menu'), () => g.toTitle());
    } else if (o.slate) {
      const ready = sdk.adState === 'ready';
      const b = btn('slate', 'hot', ready ? `${ICON.ad} ${t('adSlate')}` : `<span class="sub">${t('unavailable')}</span>`, () => void g.cleanSlate());
      b.disabled = !ready;
      if (ready) row.after(el(`<p><small>${t('adSlateInfo')}</small></p>`));
    }
    if (o.assist && !win) {
      const box = el(`<div class="assist" id="assist"><p>${t('assist')}</p><button class="btn green" id="assist-take">${ICON.play} ${t('assistTake')}</button></div>`);
      const take = $<HTMLButtonElement>('#assist-take', box);
      take.onclick = () => {
        g.takeAssist();
        take.disabled = true;
        take.textContent = t('assistTaken');
      };
      row.after(box);
    }
    if (o.daily) {
      const box = el('<div class="rank" id="rankBox"></div>');
      s.append(box);
      this.rankBox(box, { score: r.score, rate: r.rate });
    }
    if (win && o.canSave) {
      const b = el(`<button class="link" id="save-bp">${t('save')}</button>`);
      b.onclick = () => {
        b.textContent = g.saveBlueprint() ? t('saved') : t('full');
        (b as HTMLButtonElement).disabled = true;
      };
      s.append(b);
    }
    s.querySelectorAll<SVGElement>('.star').forEach((e, i) => {
      if (e.dataset.on !== '1') return;
      setTimeout(() => {
        if (!e.isConnected) return;
        e.classList.add('on');
        g.audio.star(i);
      }, 260 + i * 260);
    });
  }

  pause(): void {
    const g = this.g;
    const s = this.sheet(`<h2>${t('paused')}</h2><div class="list">
      <button class="btn green" id="resume">${ICON.play}${t('resume')}</button>
      ${g.mode === 'run' ? `<button class="btn" id="p-restart">${ICON.undo}${t('restart')}</button>` : ''}
      <button class="btn" id="p-levels">${ICON.grid}${t('levels')}</button>
      <button class="btn" id="p-settings">${ICON.gear}${t('settings')}</button>
      <button class="btn" id="p-menu">${t('menu')}</button></div>`);
    s.id = 'pauseSheet';
    $('#resume', s).onclick = () => g.closeMenu();
    if (g.mode === 'run') $('#p-restart', s).onclick = () => g.backToBuild();
    $('#p-levels', s).onclick = () => this.levels();
    $('#p-settings', s).onclick = () => this.settings();
    $('#p-menu', s).onclick = () => g.toTitle();
  }

  settings(): void {
    const g = this.g;
    const o = g.save.settings;
    const s = this.sheet(`${this.head(t('settings'))}<div class="list">
      <div class="opt"><span>${t('sound')}</span><button class="btn" id="o-mute">${t(o.mute ? 'off' : 'on')}</button></div>
      <div class="opt"><span>${t('marks')}</span><button class="btn" id="o-marks">${t(o.marks ? 'on' : 'off')}</button></div>
      <div class="opt"><span>${t('scale')}</span><button class="btn" id="o-scale">${Math.round(o.scale * 100)}%</button></div>
      <div class="opt"><span>${t('low')}</span><button class="btn" id="o-low">${t(o.low ? 'on' : 'off')}</button></div></div>
      <p><small class="ver">v1.1.0</small></p>`);
    this.closable(s);
    const bind = (id: string, fn: () => void): void => {
      $(id, s).onclick = () => {
        fn();
        g.settingsChanged();
        this.settings();
      };
    };
    $('#o-mute', s).onclick = () => {
      g.toggleMute();
      this.settings();
    };
    bind('#o-marks', () => (o.marks = !o.marks));
    bind('#o-low', () => (o.low = !o.low));
    bind('#o-scale', () => (o.scale = o.scale >= 1.3 ? 1 : o.scale >= 1.15 ? 1.3 : 1.15));
  }

  levels(): void {
    const g = this.g;
    // also pays rewards for progress made before they existed
    const paid = claimRewards(g.save);
    if (paid.length) {
      g.settingsChanged();
      g.ui.toast(`+${fmt(paid.reduce((a, r) => a + r.coins, 0))} ${t('coins')}`);
    }
    const stars = totalStars(g.save);
    const three = nextThreeGoal(g.save);
    const all = packs(g.save);
    const today = g.unlocked(9) ? `<button class="btn teal" id="lv-daily">${ICON.sun}${t(g.save.daily.claimed === g.today() ? 'dailyDone' : 'dailyNew')}</button>` : '';
    const s = this.sheet(
      `${this.head(t('levels'))}<p><small>${t('starRule')} · ${t('hintRule')}</small></p>
        <div class="goalbar">${today}<span id="three">${three ? t('threeGoal', { a: three.have, b: three.goal, n: three.need, c: three.coins }) : t('threeAll')}</span></div><div class="scroll">${all
        .map((p) => {
          const ls = LEVELS.filter((l) => l.ch === p.ch);
          const clear = p.cleared === p.levels ? `✓ ${t('packCleared')}` : t('packClear', { a: p.cleared, b: p.levels, c: PACK_CLEAR_COINS });
          const goal = p.stars >= p.goal ? `✓ ${t('packStarred')}` : t('packGoal', { a: p.stars, b: p.goal, c: PACK_STARS_COINS });
          return `<div class="chap"><span>${t('pack', { n: p.ch })} · ${tk('ch' + p.ch)}</span><span>★ ${p.stars}/${p.max}</span></div>
            <div class="packbar" data-pack="${p.ch}"><i style="width:${(p.stars / p.max) * 100}%"></i><u style="left:${(p.goal / p.max) * 100}%"></u></div><p class="packgoal"><small>${clear} &nbsp;·&nbsp; ${goal}</small></p><div class="levels">${ls
            .map((l) => {
              const n = g.save.stars[l.id] ?? 0;
              const open = g.unlocked(l.id);
              const cls = l.id === g.nextLevelId() ? ' hot' : '';
              return `<button class="btn lv${cls}" data-lv="${l.id}" ${open ? '' : 'disabled'} title="${l.name}">${open ? l.id : ICON.lock}${
                open ? `<i>${'<b>★</b>'.repeat(n)}${'★'.repeat(3 - n)}</i>` : ''
              }</button>`;
            })
            .join('')}</div>`;
        })
        .join('')}</div><p>${t('rank')}: <b>${tk('r' + rankOf(stars))}</b> · ★ ${stars}${
        rankOf(stars) < 4 ? ` / ${RANKS[rankOf(stars) + 1]}` : ''
      }</p>`,
      true,
    );
    s.id = 'levelSheet';
    this.closable(s);
    s.querySelectorAll<HTMLElement>('[data-lv]').forEach((b) => (b.onclick = () => g.startLevel(Number(b.dataset.lv))));
    const daily = s.querySelector<HTMLElement>('#lv-daily');
    if (daily) daily.onclick = () => this.daily();
    $('.lv.hot', s)?.scrollIntoView({ block: 'center' });
  }

  daily(): void {
    const g = this.g;
    const d = g.save.daily;
    const today = g.today();
    const mine = d.date === today && d.score > 0;
    const c = document.createElement('canvas');
    const l = g.dailyLevel();
    g.renderer.thumb(c, l, []);
    c.style.cssText = 'width:130px;height:150px;border:3px solid #a8752c;border-radius:12px;align-self:center;box-shadow:0 4px 9px rgba(60,25,0,.4)';
    const s = this.sheet(`${this.head(t('daily'))}<p>${today} UTC · ${t('streak', { n: liveStreak(d, today, g.yesterday()) })}</p><p>${t('dailyInfo')}</p>
      <p>${mine ? `${t('dailyBest', { p: Math.floor(d.rate * 100) })} · ${t('score')} ${fmt(d.score)}` : t('reward', { n: 150 })}</p>
      <button class="btn green" id="d-play">${ICON.play}${t('play')}</button><div class="rank" id="rankBox"></div>`);
    $('.head', s).after(c);
    this.rankBox($('#rankBox', s), null);
    this.closable(s);
    $('#d-play', s).onclick = () => g.startDaily();
  }

  workshop(tab: 'up' | 'gal' | 'cod' = 'up'): void {
    const s = this.sheet(
      `${this.head(t('workshop'))}<div class="tabs">${(['up', 'gal', 'cod'] as const)
        .map((k) => `<button class="btn ${k === tab ? 'teal' : ''}" data-tab="${k}">${t(k === 'up' ? 'upgrades' : k === 'gal' ? 'gallery' : 'codex')}</button>`)
        .join('')}</div><div class="scroll"><div class="list cols"></div></div>`,
      true,
    );
    this.closable(s);
    s.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => (b.onclick = () => this.workshop(b.dataset.tab as 'up')));
    const list = $('.list', s);
    if (tab === 'up') this.upgrades(list);
    else if (tab === 'gal') this.gallery(s, list);
    else this.codex(list);
  }

  private upgrades(list: HTMLElement): void {
    const g = this.g;
    for (const id of UPGRADE_IDS) {
      const n = lvl(g.save, id);
      const cost = nextCost(g.save, id);
      const e = el(`<div class="tile"><div><h3>${tk('u_' + id)}</h3><small>${tk('d_' + id)}</small><div class="pips">${UPGRADES[id]
        .map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`)
        .join('')}</div></div><button class="btn ${cost !== null && g.save.coins >= cost ? 'green' : ''}" data-buy="${id}" ${
        cost === null || g.save.coins < cost ? 'disabled' : ''
      }>${cost === null ? t('max') : ICON.coin + ' ' + fmt(cost)}</button></div>`);
      $('button', e).onclick = () => {
        if (g.buyUpgrade(id)) this.workshop('up');
      };
      list.append(e);
    }
  }

  private gallery(sheet: HTMLElement, list: HTMLElement): void {
    const g = this.g;
    const bar = el(`<div class="code"><input id="bp-in" placeholder="${t('paste')}" aria-label="${t('paste')}" maxlength="140" autocomplete="off" spellcheck="false"><button class="btn teal" id="bp-load">${t('load')}</button></div>`);
    $('.tabs', sheet).after(bar);
    $('#bp-load', bar).onclick = () => g.loadBlueprint($<HTMLInputElement>('#bp-in', bar).value);
    const title = el(`<p><small>${g.save.gallery.length} / ${gallerySlots(g.save)}</small></p>`);
    bar.after(title);
    if (!g.save.gallery.length) list.append(el(`<p>${t('emptyRack')}</p>`));
    for (const item of g.save.gallery) {
      const bp = decodeBlueprint(item.code);
      const l = bp && LEVELS[bp.level - 1];
      if (!bp || !l) continue;
      const e = el(`<div class="tile"><canvas class="thumb"></canvas><div><h3>${t('level', { n: l.id })}</h3><small>${l.name}</small><input readonly value="${item.code}" aria-label="${t('code')}"></div>
        <div style="flex:none;display:grid;gap:9px"><button class="btn green" data-a="load">${t('load')}</button><button class="btn" data-a="copy">${t('copy')}</button><button class="link" data-a="del" style="min-height:0">${t('remove')}</button></div></div>`);
      g.renderer.thumb($<HTMLCanvasElement>('canvas', e), l, bp.parts);
      $('[data-a=load]', e).onclick = () => g.loadBlueprint(item.code);
      $('[data-a=copy]', e).onclick = () => {
        const i = $<HTMLInputElement>('input', e);
        i.select();
        const ok = (): void => g.ui.toast(t('copied'));
        // clipboard access can be blocked inside the portal frame; the text stays selected for Ctrl+C
        if (navigator.clipboard) navigator.clipboard.writeText(item.code).then(ok, () => document.execCommand('copy') && ok());
        else if (document.execCommand('copy')) ok();
      };
      $('[data-a=del]', e).onclick = () => {
        g.removeBlueprint(item.id);
        this.workshop('gal');
      };
      list.append(e);
    }
  }

  private codex(list: HTMLElement): void {
    const g = this.g;
    const reached = g.nextLevelId();
    for (const p of PART_TYPES) {
      const open = reached >= PARTS[p].unlock;
      const e = el(`<div class="tile" style="${open ? '' : 'opacity:.55'}"><canvas style="width:64px;height:64px;${open ? '' : 'filter:brightness(0) opacity(.35)'}"></canvas><div><h3>${
        open ? partName(p) : '???'
      }</h3><small>${open ? partInfo(p) : t('unlockAt', { n: PARTS[p].unlock })}</small>${
        open ? `<small>${t('sortedCount', { n: g.save.codex[p] ?? 0 })} · ${t('unlockAt', { n: PARTS[p].unlock })}</small>` : ''
      }</div></div>`);
      g.renderer.icon($<HTMLCanvasElement>('canvas', e), { t: p, c: p === 'gate' ? 0 : -1 }, 64);
      list.append(e);
    }
  }

  /**
   * Today's ranking: Top 20 + the player's own best. Offline / outside CrazyGames only the local best shows.
   * With `post` (a daily result) the player may post once: nickname 1-20 characters, skip is always there.
   */
  rankBox(box: HTMLElement, post: { score: number; rate: number } | null): void {
    const g = this.g;
    const d = g.save.daily;
    const today = g.today();
    const mine = d.date === today && d.score > 0 ? t('rankMine', { s: fmt(d.score), p: Math.floor(d.rate * 100) }) : t('rankNone');
    const head = `<h3>${t('rankTitle')}</h3><p class="mine">${mine}</p>`;
    if (!g.lb.online) {
      box.innerHTML = `${head}<p><small>${t('rankLocal')}</small></p>`;
      box.dataset.state = 'local';
      return;
    }
    box.innerHTML = `${head}<div class="post"></div><ol class="lb"><li class="note">${t('rankLoading')}</li></ol>`;
    box.dataset.state = 'loading';
    const list = $('ol', box);
    const load = async (fresh: boolean): Promise<void> => {
      const res = await g.lb.top(today, fresh);
      if (!box.isConnected) return;
      if (!res.ok) {
        list.innerHTML = `<li class="note">${t('rankFail')}</li>`;
        box.dataset.state = 'failed';
        return;
      }
      box.dataset.state = 'ready';
      list.innerHTML = res.rows.length
        ? res.rows.map((r, i) => `<li><i>${i + 1}</i><span></span><b>${fmt(r.score)}</b><small>${r.rate}%</small></li>`).join('')
        : `<li class="note">${t('rankEmpty')}</li>`;
      // nicknames are other people's text: set as text, never as HTML
      list.querySelectorAll('li span').forEach((e, i) => (e.textContent = res.ok ? res.rows[i].nickname : ''));
      if (post && g.runPost === 'sent') {
        const nick = loadNick();
        const i = res.rows.findIndex((r) => r.nickname === nick && r.score === post.score);
        if (i >= 0) list.querySelectorAll('li')[i]?.classList.add('me');
      }
    };
    void load(false);
    if (!post) return;
    const area = $('.post', box);
    const form = (): void => {
      if (g.runPost !== 'ask') return;
      area.innerHTML = `<div class="nick"><input id="nick" maxlength="${NICK_MAX}" autocomplete="off" spellcheck="false" placeholder="${t('nickPh')}">
        <button class="btn green" id="lb-post">${t('post')}</button><button class="btn" id="lb-skip">${t('skip')}</button></div><p><small>${t('postNote')}</small></p>`;
      const input = $<HTMLInputElement>('#nick', area);
      const send = $<HTMLButtonElement>('#lb-post', area);
      input.value = loadNick();
      const check = (): void => {
        send.disabled = !cleanNick(input.value);
      };
      check();
      input.oninput = check;
      input.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !send.disabled) send.click();
      };
      $('#lb-skip', area).onclick = () => {
        if (g.runPost !== 'ask') return;
        g.runPost = 'skipped';
        area.innerHTML = '';
      };
      send.onclick = async () => {
        const nick = cleanNick(input.value);
        if (!nick || g.runPost !== 'ask') return;
        g.runPost = 'sending';
        storeNick(nick);
        area.innerHTML = `<p class="note">${t('rankLoading')}</p>`;
        const res = await g.lb.post(nick, post.score, post.rate);
        g.runPost = res.ok ? 'sent' : 'failed';
        if (!box.isConnected) return;
        if (!res.ok) {
          area.innerHTML = `<p class="note">${t('postFail')}</p>`;
          return;
        }
        const top = await g.lb.top(today, true);
        const n = top.ok ? placeOf(top.rows.filter((r) => !(r.nickname === nick && r.score === post.score)), post.score) : null;
        area.innerHTML = `<p class="ok">${n ? t('posted', { n }) : t('postedOut')}</p>`;
        void load(false);
      };
    };
    form();
  }

  /** dev mode: results per level by stars, the most failed first (where players get stuck) */
  devStars(): void {
    const rows = this.g.starSummary();
    const body = rows.length
      ? `<table class="dev"><tr><th>Lv</th><th>runs</th><th>0★</th><th>1★</th><th>2★</th><th>3★</th><th>fail</th><th>streak</th></tr>${rows
          .slice(0, 30)
          .map((r) => `<tr><td>${r.level}</td><td>${r.runs}</td><td>${r.s0}</td><td>${r.s1}</td><td>${r.s2}</td><td>${r.s3}</td><td>${Math.round(r.failRate * 100)}%</td><td>${r.streak}</td></tr>`)
          .join('')}</table>`
      : `<p>${t('devNone')}</p>`;
    const s = this.sheet(`${this.head(t('devStars'))}<div class="scroll">${body}</div>`, true);
    s.id = 'devStars';
    this.closable(s);
    console.table(rows);
  }

  /** Two equally sized choices: the ad, and the way on without it. */
  offer(kind: 'tinker' | 'parts', price: number): void {
    const g = this.g;
    const ready = sdk.adState === 'ready';
    const tinker = kind === 'tinker';
    const s = this.sheet(`<div class="head"><h2>${t(tinker ? 'adTinker' : 'adParts')}</h2><button class="btn sq" data-close aria-label="${t('close')}">${ICON.close}</button></div>
      <p>${t(tinker ? 'tinkerInfo' : 'partsInfo')}</p>
      <div class="row2"><button class="btn green" id="offer-ad" ${ready ? '' : 'disabled'}>${ready ? `${ICON.ad} ${tinker ? '+1' : '+2'}` : `<span class="sub">${t('unavailable')}</span>`}</button>
      <button class="btn green" id="offer-alt">${tinker ? t('noTinker') : `${ICON.coin} ${price}`}</button></div>`);
    s.id = 'offer';
    this.closable(s);
    $('#offer-ad', s).onclick = () => void g.takeOffer(kind);
    const alt = $<HTMLButtonElement>('#offer-alt', s);
    if (!tinker && g.save.coins < price) alt.disabled = true;
    alt.onclick = () => (tinker ? g.closeMenu() : g.buyParts(price));
  }

  newPart(p: (typeof PART_TYPES)[number], color: number): void {
    const s = this.sheet(`<p><b style="color:#0f8f80">${t('newPart')}</b></p><canvas style="width:132px;height:132px;align-self:center"></canvas><h2>${partName(p)}</h2><p>${partInfo(p)}</p>
      <button class="btn green" id="np-ok">${ICON.play}${t('build')}</button>`);
    s.id = 'newPart';
    this.g.renderer.icon($<HTMLCanvasElement>('canvas', s), { t: p, c: color }, 132);
    $('#np-ok', s).onclick = () => this.g.closeMenu();
  }

}
