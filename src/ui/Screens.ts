import { fmt, partInfo, partName, t, tk } from '../core/i18n';
import { decodeBlueprint } from '../game/Blueprint';
import type { Game } from '../game/Game';
import { LEVELS } from '../game/Levels';
import { PART_TYPES, PARTS } from '../game/Parts';
import { RunResult } from '../game/Scoring';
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
    return `<div class="head"><h2>${title}</h2>${coins(this.g.save.coins)}<button class="btn sq" data-close aria-label="Close">${ICON.close}</button></div>`;
  }
  private closable(s: HTMLElement): void {
    $('[data-close]', s).onclick = () => this.g.closeMenu();
  }

  result(r: RunResult, o: { jam: boolean; earned: number; best: boolean; slate: boolean; canSave: boolean; last: boolean }): void {
    const g = this.g;
    const win = r.stars > 0;
    const title = !win ? (o.jam ? t('fail') : t('almost')) : r.perfect ? t('perfect') : r.stars >= 2 ? t('great') : t('good');
    const rows: [string, string][] = [
      [t('sorted'), Math.floor(r.rate * 100) + '%'],
      [t('combo'), '+' + fmt(r.comboBonus)],
      [t('parts'), '+' + fmt(r.partBonus)],
      [t('time'), '+' + fmt(r.timeBonus)],
    ];
    const s = this.sheet(`
      <h2>${title}</h2>${starRow(r.stars)}
      <div class="tally">${rows.map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('')}
        <span class="big">${t('score')}${o.best ? ` <small style="color:#0f8f80">${t('newbest')}</small>` : ''}</span><b class="big" id="score">${fmt(r.score)}</b></div>
      <p>${coins(g.save.coins)} &nbsp;<b style="color:#0f8f80">+${fmt(o.earned)}</b>${win ? '' : ` &nbsp;·&nbsp; ${t('failTip')}`}</p>
      <div class="row2"></div>`);
    s.dataset.stars = String(r.stars);
    s.id = 'result';
    const row = $('.row2', s);
    const btn = (id: string, cls: string, html: string, fn: () => void): HTMLButtonElement => {
      const b = el(`<button class="btn ${cls}" id="${id}">${html}</button>`) as HTMLButtonElement;
      b.onclick = fn;
      row.append(b);
      return b;
    };
    btn('retry', win ? '' : 'hot', t('retry'), () => g.retry());
    if (win) {
      if (g.level.id > 0) btn('next', 'green', o.last ? t('menu') : t('next'), () => (o.last ? g.toTitle() : g.next()));
      else btn('menu', 'green', t('menu'), () => g.toTitle());
    } else if (o.slate) {
      const ready = sdk.adState === 'ready';
      const b = btn('slate', 'hot', ready ? `${ICON.ad} ${t('adSlate')}` : `<span class="sub">${t('unavailable')}</span>`, () => void g.cleanSlate());
      b.disabled = !ready;
      if (ready) row.after(el(`<p><small>${t('adSlateInfo')}</small></p>`));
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
      <div class="opt"><span>${t('low')}</span><button class="btn" id="o-low">${t(o.low ? 'on' : 'off')}</button></div></div>`);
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
    const stars = totalStars(g.save);
    const s = this.sheet(
      `${this.head(t('levels'))}<p><small>${t('starRule')}</small></p><div class="scroll">${[1, 2, 3, 4, 5]
        .map((ch) => {
          const ls = LEVELS.filter((l) => l.ch === ch);
          const got = ls.reduce((a, l) => a + (g.save.stars[l.id] ?? 0), 0);
          return `<div class="chap"><span>${ch}. ${tk('ch' + ch)}</span><span>★ ${got}/${ls.length * 3}</span></div><div class="levels">${ls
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
    this.closable(s);
    s.querySelectorAll<HTMLElement>('[data-lv]').forEach((b) => (b.onclick = () => g.startLevel(Number(b.dataset.lv))));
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
    const s = this.sheet(`${this.head(t('daily'))}<p>${today} UTC · ${t('streak', { n: d.streak })}</p><p>${t('dailyInfo')}</p>
      <p>${mine ? `${t('dailyBest', { p: Math.floor(d.rate * 100) })} · ${t('score')} ${fmt(d.score)}` : t('reward', { n: 150 })}</p>
      <button class="btn green" id="d-play">${ICON.play}${t('play')}</button>`);
    $('.head', s).after(c);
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

  /** Two equally sized choices: the ad, and the way on without it. */
  offer(kind: 'tinker' | 'parts', price: number): void {
    const g = this.g;
    const ready = sdk.adState === 'ready';
    const tinker = kind === 'tinker';
    const s = this.sheet(`<div class="head"><h2>${t(tinker ? 'adTinker' : 'adParts')}</h2><button class="btn sq" data-close aria-label="Close">${ICON.close}</button></div>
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
