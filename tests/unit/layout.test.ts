import { describe, expect, it } from 'vitest';
import { computeLayout, Rect } from '../../src/ui/layout';

const hit = (a: Rect, b: Rect): boolean => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
const SCREENS = [[1280, 720], [1920, 1080], [907, 510], [821, 462], [844, 390], [667, 375], [568, 320], [390, 844], [360, 640], [320, 568], [412, 915], [768, 1024], [1024, 768], [2560, 1080], [600, 600]];

describe('layout', () => {
  it.each(SCREENS)('%i x %i: nothing overlaps or leaves the safe area', (W, H) => {
    for (const ins of [{ t: 0, r: 0, b: 0, l: 0 }, H > W ? { t: 44, r: 0, b: 34, l: 0 } : { t: 0, r: 44, b: 21, l: 44 }])
      for (const u of [1, 1.15, 1.3])
        for (const items of [1, 4, 7, 9]) {
          const l = computeLayout(W, H, ins, u, items);
          const rects = { board: l.board, topL: l.topL, topR: l.topR, tray: l.tray, actions: l.actions };
          const e = Object.entries(rects);
          const at = `u${u} n${items} ${JSON.stringify(ins)}`;
          for (const [n, r] of e) {
            expect(r.w > 0 && r.h > 0, `${n} size ${at}`).toBe(true);
            expect(r.x >= ins.l - 0.5 && r.x + r.w <= W - ins.r + 0.5, `${n} x ${at}`).toBe(true);
            expect(r.y >= ins.t - 0.5 && r.y + r.h <= H - ins.b + 0.5, `${n} y ${at}`).toBe(true);
          }
          for (let i = 0; i < e.length; i++) for (let j = i + 1; j < e.length; j++) expect(hit(e[i][1], e[j][1]), `${e[i][0]} x ${e[j][0]} ${at}`).toBe(false);
        }
  });
});
