import './ui/fonts.css';
import './ui/style.css';
import { setLocale } from './core/i18n';
import { safeLocalStorage, SaveStore } from './core/Save';
import { Game } from './game/Game';
import { loadArt, publishCss } from './render/Art';
import { sdk } from './sdk/CrazyGames';

async function boot(): Promise<void> {
  // SDK init (up to its 2.5s timeout) runs beside art/font loading, not before it:
  // on a slow portal connection the serial order added the whole init to first play.
  const sdkReady = sdk.init().then(() => sdk.loadingStart());
  const params = new URLSearchParams(location.search);
  const store = new SaveStore(sdk, safeLocalStorage());
  await Promise.all([
    sdkReady.then(() => {
      setLocale(params.get('lang') ?? sdk.locale);
      return store.load();
    }),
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
