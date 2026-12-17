import { CHUTE_PTS, FAN_HALF, FAN_REACH, FUNNEL_L, FUNNEL_R, MAGNET_R, SPLIT_PTS } from '../game/Parts';
import { PartType } from '../game/types';
import { BRASS, Ctx, drawMark, fillPattern, INK, MARBLE, oakTile, rivet, rr, vgrad } from './textures';

const OUT = 2.6;

function path(c: Ctx, pts: [number, number][], close = false): void {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
  if (close) c.closePath();
}

function brassBall(c: Ctx, x: number, y: number, r: number): void {
  const g = c.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
  BRASS.forEach((s, i) => g.addColorStop(i / 3, s));
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = g;
  c.fill();
  c.lineWidth = OUT;
  c.strokeStyle = INK;
  c.stroke();
}

function bar(c: Ctx, half: number, h: number, fill: string | CanvasGradient): void {
  rr(c, -half, -h, half * 2, h * 2, h);
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = OUT;
  c.strokeStyle = INK;
  c.stroke();
}

/** Static art of a part around the origin, unrotated. Moving bits are in drawLive. */
export function drawPart(c: Ctx, t: PartType, color: number): void {
  c.lineJoin = 'round';
  c.lineCap = 'round';
  switch (t) {
    case 'ramp': {
      rr(c, -49, -6, 98, 12, 6);
      fillPattern(c, oakTile(), 0.5);
      c.fill();
      c.fillStyle = vgrad(c, -6, 6, ['rgba(255,236,190,.55)', 'rgba(255,220,150,0)', 'rgba(70,30,5,.5)']);
      c.fill();
      c.lineWidth = OUT;
      c.strokeStyle = INK;
      c.stroke();
      c.strokeStyle = 'rgba(255,250,225,.8)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(-40, -3.2);
      c.lineTo(40, -3.2);
      c.stroke();
      for (const x of [-42, 42]) rivet(c, x, 0, 3.2);
      break;
    }
    case 'chute': {
      const smooth = (): void => {
        c.beginPath();
        c.moveTo(CHUTE_PTS[0][0], CHUTE_PTS[0][1]);
        c.quadraticCurveTo(-28, 1, CHUTE_PTS[1][0] + 4, CHUTE_PTS[1][1]);
        c.lineTo(CHUTE_PTS[2][0] - 4, CHUTE_PTS[2][1]);
        c.quadraticCurveTo(28, 1, CHUTE_PTS[3][0], CHUTE_PTS[3][1]);
      };
      for (const [col, lw] of [[INK, 14.5], ['#b4762a', 9.5], ['#e8b856', 7], ['#fff2c4', 2]] as const) {
        c.save();
        if (lw === 2) c.translate(0, -2.2);
        smooth();
        c.strokeStyle = col;
        c.lineWidth = lw;
        c.stroke();
        c.restore();
      }
      rivet(c, -46, -14, 2.8);
      rivet(c, 46, -14, 2.8);
      break;
    }
    case 'funnel': {
      const body: [number, number][] = [...FUNNEL_L, ...[...FUNNEL_R].reverse()];
      path(c, body, true);
      const g = c.createLinearGradient(-34, 0, 34, 0);
      g.addColorStop(0, 'rgba(205,245,250,.62)');
      g.addColorStop(0.3, 'rgba(160,220,230,.22)');
      g.addColorStop(0.75, 'rgba(160,220,230,.16)');
      g.addColorStop(1, 'rgba(120,195,210,.5)');
      c.fillStyle = g;
      c.fill();
      for (const side of [FUNNEL_L, FUNNEL_R]) {
        for (const [col, lw] of [[INK, 8.4], ['#7fd0d6', 4.6], ['rgba(255,255,255,.85)', 1.5]] as const) {
          path(c, side);
          c.strokeStyle = col;
          c.lineWidth = lw;
          c.stroke();
        }
      }
      c.strokeStyle = 'rgba(255,255,255,.75)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-21, -19);
      c.lineTo(-11, 1);
      c.stroke();
      rr(c, -19, 10, 38, 8, 3);
      c.fillStyle = vgrad(c, 10, 18, BRASS);
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = INK;
      c.stroke();
      break;
    }
    case 'splitter': {
      path(c, SPLIT_PTS, true);
      c.lineWidth = 8 + OUT * 2;
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth = 8;
      c.strokeStyle = '#c08a30';
      c.stroke();
      c.fillStyle = vgrad(c, -20, 28, ['#ffe7a0', '#dba645', '#9a671f']);
      c.fill();
      c.strokeStyle = 'rgba(255,250,220,.85)';
      c.lineWidth = 2;
      path(c, [[-27, 20], [0, -17]]);
      c.stroke();
      rivet(c, -20, 20, 2.6);
      rivet(c, 20, 20, 2.6);
      break;
    }
    case 'bumper': {
      c.beginPath();
      c.arc(0, 0, 16, 0, 7);
      const g = c.createRadialGradient(-5, -6, 1, 0, 0, 16);
      g.addColorStop(0, '#a5fff0');
      g.addColorStop(0.5, '#14b8a6');
      g.addColorStop(1, '#0a6a62');
      c.fillStyle = g;
      c.fill();
      c.lineWidth = OUT;
      c.strokeStyle = INK;
      c.stroke();
      brassBall(c, 0, 0, 8);
      c.fillStyle = 'rgba(255,255,255,.9)';
      c.beginPath();
      c.ellipse(-8, -9, 3.6, 2, -0.7, 0, 7);
      c.fill();
      break;
    }
    case 'gate': {
      const m = MARBLE[color];
      c.globalAlpha = 0.88;
      bar(c, 33, 6, vgrad(c, -6, 6, [m.light, m.base, m.dark]));
      c.globalAlpha = 1;
      c.strokeStyle = 'rgba(255,255,255,.85)';
      c.lineWidth = 1.6;
      path(c, [[-20, -3], [20, -3]]);
      c.stroke();
      brassBall(c, -31, 0, 6.5);
      brassBall(c, 31, 0, 6.5);
      c.beginPath();
      c.arc(0, 0, 10.5, 0, 7);
      c.fillStyle = m.base;
      c.fill();
      c.lineWidth = OUT;
      c.strokeStyle = INK;
      c.stroke();
      drawMark(c, color, 5.6, color === 2 || color === 3 ? m.ink : '#fff');
      break;
    }
    case 'magnet': {
      const shoe = (): void => {
        c.beginPath();
        c.moveTo(-11, 15);
        c.lineTo(-11, 0);
        c.arc(0, 0, 11, Math.PI, 0);
        c.lineTo(11, 15);
      };
      c.lineCap = 'butt';
      shoe();
      c.strokeStyle = INK;
      c.lineWidth = 16;
      c.stroke();
      const g = c.createLinearGradient(-18, -18, 18, 10);
      g.addColorStop(0, '#ff9b8c');
      g.addColorStop(0.45, '#e23b3b');
      g.addColorStop(1, '#9c1620');
      shoe();
      c.strokeStyle = g;
      c.lineWidth = 11;
      c.stroke();
      for (const x of [-11, 11]) {
        c.fillStyle = vgrad(c, 7, 17, ['#ffffff', '#c9d2d8', '#8b979f']);
        c.fillRect(x - 5.5, 8, 11, 8.5);
        c.strokeStyle = INK;
        c.lineWidth = 2;
        c.strokeRect(x - 6.5, 8, 13, 9);
      }
      c.strokeStyle = 'rgba(255,255,255,.75)';
      c.lineWidth = 2.2;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(0, 0, 13.5, 3.5, 4.5);
      c.stroke();
      break;
    }
    case 'belt': {
      rr(c, -64, -11, 128, 22, 11);
      c.fillStyle = vgrad(c, -11, 11, ['#6b6f78', '#3a3d45', '#22242a']);
      c.fill();
      c.lineWidth = OUT;
      c.strokeStyle = INK;
      c.stroke();
      rr(c, -52, -5, 104, 10, 4);
      c.fillStyle = vgrad(c, -5, 5, BRASS);
      c.fill();
      c.lineWidth = 1.6;
      c.stroke();
      brassBall(c, -53, 0, 7);
      brassBall(c, 53, 0, 7);
      break;
    }
    case 'fan': {
      rr(c, -23, -23, 46, 46, 11);
      c.fillStyle = vgrad(c, -23, 23, ['#8be8dc', '#1fa99a', '#0d655d']);
      c.fill();
      c.lineWidth = OUT;
      c.strokeStyle = INK;
      c.stroke();
      c.beginPath();
      c.arc(0, 0, 18, 0, 7);
      c.fillStyle = '#17322f';
      c.fill();
      c.stroke();
      for (const [x, y] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) rivet(c, x, y, 2.3);
      c.fillStyle = '#fff6cf';
      path(c, [[-6, -24], [0, -32], [6, -24]], true);
      c.fill();
      c.stroke();
      break;
    }
    case 'tramp': {
      c.strokeStyle = INK;
      for (const [col, lw] of [[INK, 5], ['#d8dfe4', 2.4]] as const) {
        c.strokeStyle = col;
        c.lineWidth = lw;
        for (const x of [-18, 0, 18]) {
          path(c, [[x - 5, 5], [x + 5, 8], [x - 5, 11], [x + 5, 14], [x, 17]]);
          c.stroke();
        }
      }
      rr(c, -28, 15, 56, 5, 2.5);
      c.fillStyle = '#9a671f';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = INK;
      c.stroke();
      bar(c, 33, 5.5, vgrad(c, -6, 6, ['#ffd0ea', '#f472b6', '#a81f69']));
      c.strokeStyle = 'rgba(255,255,255,.85)';
      c.lineWidth = 1.6;
      path(c, [[-26, -2.6], [26, -2.6]]);
      c.stroke();
      break;
    }
    case 'prism': {
      path(c, [[0, -22], [21, 15], [-21, 15]], true);
      const g = c.createLinearGradient(-20, 0, 20, 0);
      ['rgba(255,120,120,.75)', 'rgba(255,225,120,.75)', 'rgba(140,255,170,.75)', 'rgba(120,190,255,.8)', 'rgba(200,140,255,.8)'].forEach((s, i) =>
        g.addColorStop(i / 4, s),
      );
      c.fillStyle = 'rgba(255,255,255,.55)';
      c.fill();
      c.fillStyle = g;
      c.fill();
      c.lineWidth = OUT + 1;
      c.strokeStyle = INK;
      c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.9)';
      c.lineWidth = 2;
      path(c, [[-13, 9], [0, -15]]);
      c.stroke();
      path(c, [[0, -15], [2, 14]]);
      c.globalAlpha = 0.5;
      c.stroke();
      c.globalAlpha = 1;
      break;
    }
    case 'reverse': {
      const g = c.createLinearGradient(-33, 0, 33, 0);
      ['#ef4444', '#facc15', '#f5f0ff', '#3b82f6', '#22c55e'].forEach((s, i) => g.addColorStop(i / 4, s));
      c.globalAlpha = 0.9;
      bar(c, 33, 5, g);
      c.globalAlpha = 1;
      brassBall(c, -31, 0, 6.5);
      brassBall(c, 31, 0, 6.5);
      c.beginPath();
      c.arc(0, 0, 11, 0, 7);
      c.fillStyle = '#fdf6e3';
      c.fill();
      c.lineWidth = OUT;
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth = 2.2;
      for (const s of [1, -1]) {
        path(c, [[-5 * s, -3 * s], [5 * s, -3 * s], [2 * s, -6 * s]]);
        c.stroke();
      }
      break;
    }
  }
}

export interface LiveState {
  time: number;
  /** machine is switched on */
  on: boolean;
  /** splitter/prism: which side is next (-1 left, 1 right) */
  side: number;
  /** 0..1, decays after a hit */
  kick: number;
  /** show reach of magnets and fans */
  field: boolean;
}

/** Animated details, drawn every frame on top of the cached sprite (already rotated). */
export function drawLive(c: Ctx, t: PartType, s: LiveState): void {
  const time = s.on ? s.time : 0;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (t === 'splitter') {
    c.save();
    c.translate(0, -19);
    c.rotate(s.side * -0.55);
    c.fillStyle = '#14b8a6';
    c.strokeStyle = INK;
    c.lineWidth = 2;
    rr(c, -3.4, -17, 6.8, 22, 3.4);
    c.fill();
    c.stroke();
    c.restore();
    c.strokeStyle = INK;
    c.lineWidth = 3.4;
    const d = s.side;
    path(c, [[-8 * d, 10], [8 * d, 10], [3 * d, 5]]);
    c.stroke();
    path(c, [[8 * d, 10], [3 * d, 15]]);
    c.stroke();
  } else if (t === 'prism') {
    const chip = (x: number, a: string, b: string): void => {
      c.beginPath();
      c.arc(x, 19, 5.4, Math.PI * 0.5, Math.PI * 1.5);
      c.fillStyle = a;
      c.fill();
      c.beginPath();
      c.arc(x, 19, 5.4, -Math.PI * 0.5, Math.PI * 0.5);
      c.fillStyle = b;
      c.fill();
      c.beginPath();
      c.arc(x, 19, 5.4, 0, 7);
      c.strokeStyle = INK;
      c.lineWidth = 1.8;
      c.stroke();
    };
    // purple gives red + blue, green gives yellow + blue
    chip(16 * s.side, MARBLE[0].base, MARBLE[2].base);
    chip(-16 * s.side, MARBLE[1].base, MARBLE[1].base);
  } else if (t === 'belt') {
    const off = (time * 60) % 18;
    c.save();
    c.beginPath();
    c.rect(-46, -5, 92, 10);
    c.clip();
    c.strokeStyle = '#5b350c';
    c.lineWidth = 2.6;
    for (let x = -64 + off; x < 60; x += 18) {
      path(c, [[x - 3, -3.4], [x + 1.5, 0], [x - 3, 3.4]]);
      c.stroke();
    }
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,.35)';
    c.lineWidth = 2;
    for (let x = -50 + off; x < 50; x += 18) {
      path(c, [[x, -9], [x + 6, -9]]);
      c.stroke();
      path(c, [[-x, 9], [-x - 6, 9]]);
      c.stroke();
    }
  } else if (t === 'fan') {
    if (s.field || s.on) {
      c.strokeStyle = 'rgba(255,255,255,.75)';
      for (let i = 0; i < 7; i++) {
        const k = (((s.time * 1.1 + i * 0.37) % 1) + 1) % 1;
        const x = -FAN_HALF + 5 + ((i * 17) % (FAN_HALF * 2 - 8));
        c.globalAlpha = Math.sin(k * Math.PI) * (s.on ? 0.75 : 0.4);
        c.lineWidth = 2.2;
        path(c, [[x, -30 - k * (FAN_REACH - 40)], [x, -44 - k * (FAN_REACH - 40)]]);
        c.stroke();
      }
      c.globalAlpha = 1;
    }
    c.save();
    c.rotate(time * 16);
    c.fillStyle = '#d9fff8';
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      c.beginPath();
      c.ellipse(8.5, 2, 7.5, 4, 0.35, 0, 7);
      c.fill();
    }
    c.restore();
    c.beginPath();
    c.arc(0, 0, 4.4, 0, 7);
    c.fillStyle = '#e9bf5c';
    c.fill();
    c.lineWidth = 1.8;
    c.strokeStyle = INK;
    c.stroke();
  } else if (t === 'magnet') {
    c.strokeStyle = '#d64545';
    for (let i = 0; i < 3; i++) {
      const k = 1 - ((s.time * 0.6 + i / 3) % 1);
      c.globalAlpha = (1 - k) * k * (s.on ? 1.9 : 1.2);
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 20 + k * (MAGNET_R - 20), 0, 7);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  if (s.kick > 0 && (t === 'bumper' || t === 'tramp' || t === 'gate')) {
    c.globalAlpha = s.kick * 0.8;
    c.strokeStyle = '#fff';
    c.lineWidth = 4;
    if (t === 'bumper') {
      c.beginPath();
      c.arc(0, 0, 17 + (1 - s.kick) * 9, 0, 7);
    } else path(c, [[-30, 0], [30, 0]]);
    c.stroke();
    c.globalAlpha = 1;
  }
}
