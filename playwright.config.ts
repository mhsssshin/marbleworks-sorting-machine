import { defineConfig } from '@playwright/test';

// Runs against the real single-file build, opened from disk: `npm run build` first.
const view = (name: string, width: number, height: number, touch: boolean) => ({
  name,
  use: { viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 },
});
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60000,
  workers: 2,
  reporter: 'list',
  use: { browserName: 'chromium', contextOptions: { reducedMotion: 'reduce' }, screenshot: 'only-on-failure' },
  projects: [view('desktop', 1280, 720, false), view('crazygames-frame', 821, 462, false), view('crazygames-desktop', 907, 510, false),view('phone-portrait', 390, 844, true), view('phone-landscape', 844, 390, true), view('phone-small', 360, 640, true)],
});
