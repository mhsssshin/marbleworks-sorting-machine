/**
 * Thin wrapper over CrazyGames HTML5 SDK v3. Every call is safe when the script is blocked,
 * offline, or running outside the portal: the game then plays exactly the same, without ads.
 */
interface AdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (e: unknown) => void;
}
interface SdkV3 {
  init(): Promise<void>;
  environment?: 'local' | 'crazygames' | 'disabled';
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    settings?: { muteAudio?: boolean };
    addSettingsChangeListener?(cb: (s: { muteAudio?: boolean }) => void): void;
  };
  ad: {
    requestAd(type: 'midgame' | 'rewarded', cb: AdCallbacks): void;
    hasAdblock?(): Promise<boolean>;
  };
  data: {
    getItem(k: string): string | null | Promise<string | null>;
    setItem(k: string, v: string): void | Promise<void>;
  };
  user?: { systemInfo?: { locale?: string; countryCode?: string } };
}
declare global {
  interface Window {
    CrazyGames?: { SDK?: SdkV3 };
  }
}

export type AdState = 'ready' | 'unavailable';

const INIT_TIMEOUT = 2500;
const AD_TIMEOUT = 12000;
const RETRY_AFTER = 60000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout')), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        res(v);
      },
      (e) => {
        clearTimeout(t);
        rej(e);
      },
    );
  });
}

export class CrazyGamesSdk {
  ready = false;
  adState: AdState = 'unavailable';
  private sdk: SdkV3 | null = null;
  private playing = false;
  private loading = false;
  private busy = false;
  private blocked = false;
  /** audio mute + simulation stop while an ad is on screen */
  onAdPause: (paused: boolean) => void = () => {};
  onMute: (muted: boolean) => void = () => {};

  async init(): Promise<void> {
    const sdk = window.CrazyGames?.SDK;
    if (!sdk) return;
    try {
      await withTimeout(sdk.init(), INIT_TIMEOUT);
      if (sdk.environment === 'disabled') return;
      this.sdk = sdk;
      this.ready = true;
      this.adState = 'ready';
      const settings = sdk.game.settings;
      if (settings?.muteAudio) this.onMute(true);
      sdk.game.addSettingsChangeListener?.((s) => this.onMute(!!s.muteAudio));
      if (sdk.ad.hasAdblock)
        withTimeout(sdk.ad.hasAdblock(), 4000).then(
          (blocked) => {
            this.blocked = blocked;
            if (blocked) this.adState = 'unavailable';
          },
          () => {},
        );
    } catch {
      this.sdk = null;
    }
  }

  private call(fn: (s: SdkV3) => void): void {
    if (!this.sdk) return;
    try {
      fn(this.sdk);
    } catch {
      /* the portal must never be able to break the game */
    }
  }

  /** 'crazygames' on the portal, 'local' in its dev mode, '' without the SDK (file://, other sites) */
  get env(): string {
    return this.sdk?.environment ?? '';
  }

  /** a rewarded ad can be offered now: the SDK has ads and the browser is online */
  get canReward(): boolean {
    return this.adState === 'ready' && !(typeof navigator !== 'undefined' && navigator.onLine === false);
  }

  get locale(): string {
    let l: string | undefined;
    this.call((s) => (l = s.user?.systemInfo?.locale));
    return l ?? (typeof navigator === 'undefined' ? 'en' : navigator.language) ?? 'en';
  }

  loadingStart(): void {
    if (this.loading) return;
    this.loading = true;
    this.call((s) => s.game.loadingStart());
  }
  loadingStop(): void {
    if (!this.loading) return;
    this.loading = false;
    this.call((s) => s.game.loadingStop());
  }
  gameplayStart(): void {
    if (this.playing) return;
    this.playing = true;
    this.call((s) => s.game.gameplayStart());
  }
  gameplayStop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.call((s) => s.game.gameplayStop());
  }
  happytime(): void {
    this.call((s) => s.game.happytime());
  }

  /** Resolves true only when an ad finished. Never rejects, never hangs. */
  showAd(type: 'midgame' | 'rewarded'): Promise<boolean> {
    if (!this.sdk || this.busy) return Promise.resolve(false);
    this.busy = true;
    const resume = this.playing;
    this.gameplayStop();
    return new Promise((resolve) => {
      let done = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (ok: boolean): void => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.busy = false;
        this.onAdPause(false);
        if (resume) this.gameplayStart();
        resolve(ok);
      };
      // covers a request that is never answered; once an ad has started it may run as long as it likes
      timer = setTimeout(() => finish(false), AD_TIMEOUT);
      this.onAdPause(true);
      try {
        this.sdk!.ad.requestAd(type, {
          adStarted: () => {
            clearTimeout(timer);
            // a very late ad: the game had already moved on, so hold it again
            if (done) this.onAdPause(true);
          },
          adFinished: () => (done ? this.onAdPause(false) : finish(true)),
          adError: () => {
            if (type === 'rewarded' && this.adState === 'ready') {
              this.adState = 'unavailable';
              // "no ad right now" is temporary; ad blockers are detected separately
              setTimeout(() => !this.blocked && (this.adState = 'ready'), RETRY_AFTER);
            }
            if (done) this.onAdPause(false);
            else finish(false);
          },
        });
      } catch {
        finish(false);
      }
    });
  }

  async getItem(key: string): Promise<string | null> {
    if (!this.sdk) return null;
    try {
      return (await withTimeout(Promise.resolve(this.sdk.data.getItem(key)), 3000)) ?? null;
    } catch {
      return null;
    }
  }
  setItem(key: string, value: string): void {
    this.call((s) => {
      Promise.resolve(s.data.setItem(key, value)).catch(() => {});
    });
  }
}

export const sdk = new CrazyGamesSdk();
