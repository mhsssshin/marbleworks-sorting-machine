import './ui/fonts.css';
import './ui/style.css';
import { setLocale } from './core/i18n';
import { safeLocalStorage, SaveStore } from './core/Save';
import { Game } from './game/Game';
import { loadArt, publishCss } from './render/Art';
import { sdk } from './sdk/CrazyGames';

async function boot(): Promise<void> {
  await sdk.init();
  sdk.loadingStart();
  const params = new URLSearchParams(location.search);
  setLocale(params.get('lang') ?? sdk.locale);
  const store = new SaveStore(sdk, safeLocalStorage());
  await Promise.all([
    store.load(),
    loadArt(),
    // canvas text needs the fonts up front; they are inlined, so this takes a few milliseconds
    Promise.race([
      Promise.all([document.fonts.load('20px "Lilita One"'), document.fonts.load('800 14px Nunito')]),
      new Promise((r) => setTimeout(r, 1200)),
    ]).catch(() => {}),
  ]);
  publishCss();
  const game = new Game(store);
  if (params.has('e2e')) (window as unknown as { __mw: unknown }).__mw = game.debug();
  const loop = (now: number): void => {
    game.frame(now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame((now) => {
    loop(now);
    document.getElementById('boot')?.remove();
    sdk.loadingStop();
  });
}

void boot();
