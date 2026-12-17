/** Store cover illustration, drawn large with the game's own materials. Bundled by make_covers.mjs, not shipped. */
import { Rng } from '../src/core/rng';
import { BRASS, canvas, Ctx, drawMark, fillPattern, INK, MARBLE, mapleTile, oakTile, paintGear, paintMarble, rr, vgrad } from '../src/render/textures';

interface Scene {
  w: number;
  h: number;
  funnel: { x: number; y: number; s: number };
  jars: { y: number; h: number; x0: number; x1: number };
  logo: { x: number; y: number; size: number; lines: string[]; tilt: number; gap: number };
  gears: [number, number, number, number][];
  /** hero marbles: x, y, radius, colour, look x, look y, mood, trail angle in degrees */
  heroes: [number, number, number, number, number, number, number, number][];
  seed: number;
}

const SCENES: Record<string, Scene> = {
  landscape: {
    w: 1920, h: 1080, seed: 4,
    funnel: { x: 1430, y: -40, s: 1.35 },
    jars: { y: 800, h: 330, x0: 40, x1: 1880 },
    logo: { x: 560, y: 245, size: 268, lines: ['MARBLE', 'WORKS'], tilt: -0.055, gap: 0.86 },
    gears: [[1905, 520, 250, 18], [1000, 30, 150, 12], [30, 720, 190, 15]],
    heroes: [
      [1440, 560, 104, 0, -0.5, 0.5, 1, -90], [1130, 650, 92, 1, -0.7, 0.4, 0, -38], [1735, 655, 96, 3, 0.4, 0.7, 2, -135], [840, 742, 74, 2, -0.2, 0.9, 1, -35],
    ],
  },
  square: {
    w: 800, h: 800, seed: 9,
    funnel: { x: 400, y: -190, s: 0.8 },
    jars: { y: 628, h: 220, x0: 8, x1: 792 },
    logo: { x: 400, y: 190, size: 196, lines: ['MARBLE', 'WORKS'], tilt: -0.05, gap: 0.84 },
    gears: [[800, 440, 130, 14], [5, 470, 110, 12]],
    heroes: [[235, 525, 66, 0, -0.3, 0.8, 1, -60], [560, 515, 70, 1, 0.5, 0.7, 2, -118], [400, 560, 58, 2, 0, 0.9, 0, -90], [715, 575, 50, 3, 0.2, 0.9, 1, -120]],
  },
  portrait: {
    w: 800, h: 1200, seed: 6,
    funnel: { x: 400, y: -30, s: 1.12 },
    jars: { y: 975, h: 260, x0: 8, x1: 792 },
    logo: { x: 400, y: 640, size: 196, lines: ['MARBLE', 'WORKS'], tilt: -0.05, gap: 0.84 },
    gears: [[790, 300, 150, 14], [10, 420, 130, 13], [800, 900, 110, 12]],
    heroes: [[405, 462, 74, 0, 0, 0.9, 1, -90], [185, 500, 60, 1, -0.6, 0.6, 0, -50], [628, 490, 64, 3, 0.6, 0.6, 2, -125], [250, 925, 56, 2, -0.1, 0.9, 1, -65], [612, 925, 54, 3, 0.3, 0.9, 1, -110]],
  },
};
const JAR_COLORS = [2, 1, 0, 3];

function background(c: Ctx, s: Scene, rng: Rng): void {
  const u = Math.min(s.w, s.h) / 800;
  const plank = 178 * u;
  for (let x = 0, i = 0; x < s.w; x += plank, i++) {
    c.save();
    c.beginPath();
    c.rect(x, 0, plank + 1, s.h);
    c.clip();
    c.translate(x, 0);
    c.rotate(Math.PI / 2);
    fillPattern(c, i % 2 ? oakTile() : mapleTile(), 2.2 * u, i * 91, i * 57);
    c.fillRect(0, -plank - 1, s.h, plank + 1);
    c.restore();
    c.fillStyle = `rgba(226,150,66,${0.45 + (i % 3) * 0.08})`;
    c.fillRect(x, 0, plank, s.h);
    for (let g = 0; g < 46; g++) {
      const gx = x + rng.next() * plank;
      const gy = rng.range(-0.2, 1) * s.h;
      const len = rng.range(90, 420) * u;
      c.strokeStyle = rng.next() < 0.65 ? `rgba(120,58,14,${rng.range(0.07, 0.22)})` : `rgba(255,236,190,${rng.range(0.08, 0.24)})`;
      c.lineWidth = rng.range(1, 3) * u;
      c.beginPath();
      c.moveTo(gx, gy);
      c.quadraticCurveTo(gx + rng.range(-9, 9) * u, gy + len / 2, gx, gy + len);
      c.stroke();
    }
    c.fillStyle = 'rgba(92,42,8,.55)';
    c.fillRect(x - 2 * u, 0, 4 * u, s.h);
    c.fillStyle = 'rgba(255,235,190,.5)';
    c.fillRect(x + 2 * u, 0, 2 * u, s.h);
  }
  // sun from the top left
  const D = Math.hypot(s.w, s.h);
  c.save();
  c.globalCompositeOperation = 'soft-light';
  for (let i = 0; i < 9; i++) {
    const a = 0.12 + i * 0.16;
    c.fillStyle = `rgba(255,250,215,${i % 2 ? 0.35 : 0.75})`;
    c.beginPath();
    c.moveTo(-80, -80);
    c.lineTo(Math.cos(a) * D * 1.4, Math.sin(a) * D * 1.4);
    c.lineTo(Math.cos(a + 0.085) * D * 1.4, Math.sin(a + 0.085) * D * 1.4);
    c.fill();
  }
  c.restore();
  const g = c.createRadialGradient(s.funnel.x * 0.75, s.h * 0.42, 0, s.w * 0.5, s.h * 0.5, D * 0.62);
  g.addColorStop(0, 'rgba(255,248,214,.7)');
  g.addColorStop(0.5, 'rgba(255,222,150,.2)');
  g.addColorStop(1, 'rgba(128,52,6,.5)');
  c.fillStyle = g;
  c.fillRect(0, 0, s.w, s.h);
}

function soft(c: Ctx, k: number, fn: () => void): void {
  c.save();
  c.shadowColor = 'rgba(70,28,2,.55)';
  c.shadowBlur = 22 * k;
  c.shadowOffsetX = 9 * k;
  c.shadowOffsetY = 16 * k;
  fn();
  c.restore();
}

function ball(c: Ctx, x: number, y: number, r: number, color: number, spin: number, mark = true): void {
  const m = paintMarble(color, r, false);
  const d = m.half;
  for (const [k, img] of [['body', m.body], ['mark', m.mark], ['gloss', m.gloss]] as const) {
    if (k === 'mark' && !mark) continue;
    c.save();
    c.translate(x, y);
    if (k === 'mark') c.rotate(spin);
    c.drawImage(img, -d, -d, d * 2, d * 2);
    c.restore();
  }
}

/** Speed streak behind a flying marble. `deg` points to where it came from. */
function trail(c: Ctx, x: number, y: number, r: number, color: number, deg: number, len: number): void {
  const a = (deg * Math.PI) / 180;
  c.save();
  c.translate(x, y);
  c.rotate(a);
  for (const [w, al] of [[0.92, 0.5], [0.55, 0.6]] as const) {
    const g = c.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, w > 0.6 ? MARBLE[color].base : '#fffbe6');
    g.addColorStop(1, 'rgba(255,250,220,0)');
    c.globalAlpha = al;
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, -r * w);
    c.quadraticCurveTo(len * 0.5, -r * w * 0.55, len, 0);
    c.quadraticCurveTo(len * 0.5, r * w * 0.55, 0, r * w);
    c.fill();
  }
  c.restore();
}

function hero(c: Ctx, [x, y, r, color, lx, ly, mood]: Scene['heroes'][number]): void {
  soft(c, r / 70, () => {
    c.beginPath();
    c.arc(x, y, r * 0.95, 0, 7);
    c.fillStyle = INK;
    c.fill();
  });
  ball(c, x, y, r, color, 0, false);
  c.save();
  c.translate(x + lx * r * 0.14, y + ly * r * 0.1);
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(s * r * 0.27, -r * 0.1, r * 0.22, r * 0.28, 0, 0, 7);
    c.fillStyle = '#fffdf6';
    c.fill();
    c.lineWidth = r * 0.055;
    c.strokeStyle = INK;
    c.stroke();
    c.beginPath();
    c.ellipse(s * r * 0.27 + lx * r * 0.08, -r * 0.1 + ly * r * 0.11, r * 0.12, r * 0.145, 0, 0, 7);
    c.fillStyle = INK;
    c.fill();
    c.beginPath();
    c.arc(s * r * 0.27 + lx * r * 0.08 - r * 0.045, -r * 0.15 + ly * r * 0.11, r * 0.045, 0, 7);
    c.fillStyle = '#fff';
    c.fill();
  }
  c.beginPath();
  if (mood === 0) {
    c.ellipse(0, r * 0.38, r * 0.13, r * 0.17, 0, 0, 7); // "oh!"
  } else {
    const k = mood === 1 ? 1 : 1.2;
    c.moveTo(-r * 0.27 * k, r * 0.25);
    c.quadraticCurveTo(0, r * 0.33, r * 0.27 * k, r * 0.25);
    c.quadraticCurveTo(r * 0.16, r * 0.64, 0, r * 0.64);
    c.quadraticCurveTo(-r * 0.16, r * 0.64, -r * 0.27 * k, r * 0.25);
  }
  c.fillStyle = '#6d1420';
  c.fill();
  c.lineWidth = r * 0.055;
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.stroke();
  if (mood) {
    c.save();
    c.clip();
    c.beginPath();
    c.ellipse(0, r * 0.62, r * 0.17, r * 0.14, 0, 0, 7);
    c.fillStyle = '#ff8a8a';
    c.fill();
    c.restore();
  }
  c.restore();
}

function funnel(c: Ctx, s: Scene, rng: Rng): void {
  const { x, y, s: k } = s.funnel;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  const side = (sd: number): void => {
    c.moveTo(250 * sd, -20);
    c.lineTo(66 * sd, 235);
    c.lineTo(66 * sd, 330);
  };
  // marbles inside
  const r = 37;
  for (let row = 6; row >= 0; row--) {
    const yy = 292 - row * 56;
    const half = yy > 235 ? 66 : 66 + ((235 - yy) / 255) * 184;
    const n = Math.max(1, Math.floor((half * 2 - 14) / (r * 1.9)));
    for (let i = 0; i < n; i++) ball(c, (i - (n - 1) / 2) * r * 1.92 + rng.range(-3, 3), yy + rng.range(-6, 6), r, (row * 3 + i * 2 + (i >> 1)) % 4, rng.range(-1, 1));
  }
  c.beginPath();
  c.moveTo(-250, -20);
  c.lineTo(-66, 235);
  c.lineTo(-66, 330);
  c.lineTo(66, 330);
  c.lineTo(66, 235);
  c.lineTo(250, -20);
  const g = c.createLinearGradient(-230, 0, 230, 0);
  g.addColorStop(0, 'rgba(225,252,255,.62)');
  g.addColorStop(0.3, 'rgba(200,242,248,.1)');
  g.addColorStop(0.7, 'rgba(180,230,240,.08)');
  g.addColorStop(1, 'rgba(130,205,220,.5)');
  c.fillStyle = g;
  c.fill();
  c.lineJoin = c.lineCap = 'round';
  for (const sd of [-1, 1])
    for (const [col, lw] of [[INK, 34], ['#7fd3dc', 20], ['#e9fdff', 6]] as const) {
      c.beginPath();
      side(sd);
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.stroke();
    }
  c.strokeStyle = 'rgba(255,255,255,.9)';
  c.lineWidth = 17;
  c.beginPath();
  c.moveTo(-158, 52);
  c.lineTo(-92, 145);
  c.moveTo(-76, 168);
  c.lineTo(-70, 177);
  c.stroke();
  soft(c, 0.7, () => {
    rr(c, -92, 222, 184, 46, 16);
    c.fillStyle = vgrad(c, 222, 268, BRASS);
    c.fill();
  });
  c.lineWidth = 9;
  c.strokeStyle = INK;
  c.stroke();
  c.restore();
}

function jars(c: Ctx, s: Scene, rng: Rng): void {
  const { x0, x1, y, h } = s.jars;
  const step = (x1 - x0) / 4;
  const u = step / 200;
  JAR_COLORS.forEach((col, i) => {
    const x = x0 + i * step + 8 * u;
    const w = step - 16 * u;
    const m = MARBLE[col];
    soft(c, u, () => {
      rr(c, x, y, w, h, 34 * u);
      c.fillStyle = INK;
      c.fill();
    });
    c.save();
    rr(c, x, y, w, h, 34 * u);
    c.clip();
    c.fillStyle = vgrad(c, y, y + h, [m.light, m.base, m.dark]);
    c.fillRect(x, y, w, h);
    const r = 31 * u;
    for (let row = 0; row < 5; row++)
      for (let k = 0; k < 4; k++) {
        const px = x + r * 1.05 + k * r * 1.92 - (row % 2) * r * 0.9;
        const py = y + h * 0.36 + row * r * 1.62 + rng.range(-5, 5) * u;
        ball(c, px, py, r, col, rng.range(-0.6, 0.6));
      }
    c.globalAlpha = 0.16;
    c.fillStyle = m.light;
    c.fillRect(x, y, w, h);
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(255,255,255,.55)';
    rr(c, x + 17 * u, y + 34 * u, 14 * u, h * 0.5, 7 * u);
    c.fill();
    c.restore();
    rr(c, x, y, w, h, 34 * u);
    c.lineWidth = 12 * u;
    c.strokeStyle = INK;
    c.stroke();
    rr(c, x + 8 * u, y + 8 * u, w - 16 * u, h, 28 * u);
    c.lineWidth = 5 * u;
    c.strokeStyle = m.light;
    c.stroke();
    // brass rim with the colour mark
    soft(c, u * 0.5, () => {
      rr(c, x - 5 * u, y - 15 * u, w + 10 * u, 32 * u, 14 * u);
      c.fillStyle = vgrad(c, y - 15 * u, y + 17 * u, BRASS);
      c.fill();
    });
    c.lineWidth = 7 * u;
    c.strokeStyle = INK;
    c.stroke();
    c.save();
    c.translate(x + w / 2, y + 4 * u);
    c.beginPath();
    c.arc(0, 0, 33 * u, 0, 7);
    c.fillStyle = m.base;
    c.fill();
    c.stroke();
    drawMark(c, col, 17 * u, col === 2 || col === 3 ? INK : '#fff');
    c.restore();
  });
}

function logo(c: Ctx, s: Scene): void {
  const { x, y, size, lines, tilt, gap } = s.logo;
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.font = `${size}px "Lilita One"`;
  c.textBaseline = 'alphabetic';
  c.lineJoin = 'round';
  const glyphs: { ch: string; x: number; y: number; w: number; r: number }[] = [];
  lines.forEach((t, li) => {
    const ws = [...t].map((ch) => c.measureText(ch).width * 1.01);
    let px = -ws.reduce((a, b) => a + b, 0) / 2;
    [...t].forEach((ch, i) => {
      glyphs.push({ ch, x: px + ws[i] / 2, y: size * 0.33 + li * size * gap + (i % 2 ? 1 : -1) * size * 0.014, w: ws[i], r: (i % 2 ? 1 : -1) * 0.022 });
      px += ws[i];
    });
  });
  const each = (fn: (g: (typeof glyphs)[number]) => void): void => {
    for (const g of glyphs) {
      c.save();
      c.translate(g.x, g.y);
      c.rotate(g.r);
      fn(g);
      c.restore();
    }
  };
  c.textAlign = 'center';
  const ow = size * 0.23;
  const shape = (color: string, lw: number, dy: number): void => {
    c.strokeStyle = color;
    c.lineWidth = lw;
    each((g) => {
      if (g.ch !== 'O') c.strokeText(g.ch, 0, dy);
    });
  };
  c.save();
  c.shadowColor = 'rgba(70,25,0,.6)';
  c.shadowBlur = size * 0.12;
  c.shadowOffsetY = size * 0.08;
  shape(INK, ow, size * 0.035);
  c.restore();
  shape(INK, ow, 0);
  shape('#b4641a', size * 0.07, size * 0.035);
  shape('#fff4c4', size * 0.07, 0);
  each((g) => {
    if (g.ch === 'O') return;
    const gr = c.createLinearGradient(0, -size * 0.7, 0, 0);
    for (const [o, col] of [[0, '#fffbe0'], [0.42, '#ffd65c'], [0.5, '#f0a626'], [0.56, '#ffc53d'], [1, '#ff9d1c']] as const) gr.addColorStop(o, col);
    c.fillStyle = gr;
    c.fillText(g.ch, 0, 0);
  });
  // the O is a marble
  each((g) => {
    if (g.ch !== 'O') return;
    const r = size * 0.375;
    c.beginPath();
    c.arc(0, -size * 0.345, r * 1.2, 0, 7);
    c.fillStyle = INK;
    c.fill();
    ball(c, 0, -size * 0.345, r, 0, 0);
  });
  c.restore();
}

export function drawCover(name: string, scale: number): HTMLCanvasElement {
  const s = SCENES[name];
  const [el, c] = canvas(s.w * scale, s.h * scale);
  c.scale(scale, scale);
  c.imageSmoothingQuality = 'high';
  const rng = new Rng(s.seed);
  const u = Math.min(s.w, s.h) / 800;
  background(c, s, rng);
  for (const [x, y, r, n] of s.gears) {
    const g = paintGear(r, n);
    soft(c, u, () => c.drawImage(g, x - g.width / 2, y - g.height / 2));
  }
  if (name !== 'square') funnel(c, s, rng);
  // small marbles flying from the spout to their own box
  const step = (s.jars.x1 - s.jars.x0) / 4;
  const sx = s.funnel.x;
  const sy = name === 'square' ? s.h * 0.35 : s.funnel.y + 340 * s.funnel.s;
  JAR_COLORS.forEach((col, i) => {
    const tx = s.jars.x0 + (i + 0.5) * step;
    for (let k = 2; k < 5; k++) {
      const t = k / 5 + rng.range(-0.04, 0.04);
      const at = (q: number): [number, number] => [sx + (tx - sx) * q, sy + (s.jars.y - 30 * u - sy) * (q * q * 1.5 - q * 0.5)];
      const [x, y] = at(t);
      const [ox, oy] = at(t - 0.05);
      const r = rng.range(19, 29) * u;
      trail(c, x, y, r, col, (Math.atan2(oy - y, ox - x) * 180) / Math.PI, r * 4);
      ball(c, x, y, r, col, rng.range(-1, 1));
    }
  });
  for (const [x, y, r, color, , , , ang] of s.heroes) trail(c, x, y, r, color, ang, r * 3.4);
  const front = [() => jars(c, s, rng), () => logo(c, s)];
  if (name === 'portrait') front.reverse();
  for (const f of front) f();
  // sparkles, kept behind the faces
  c.fillStyle = '#fffbe0';
  for (let i = 0; i < 16; i++) {
    const x = rng.range(0.05, 0.95) * s.w;
    const y = rng.range(0.35, 0.9) * s.h;
    const r = rng.range(6, 15) * u;
    c.beginPath();
    for (let k = 0; k < 8; k++) c.lineTo(x + Math.cos((k * Math.PI) / 4) * (k % 2 ? r * 0.25 : r), y + Math.sin((k * Math.PI) / 4) * (k % 2 ? r * 0.25 : r));
    c.fill();
  }
  for (const h of s.heroes) hero(c, h);
  return el;
}
(window as unknown as { drawCover: typeof drawCover }).drawCover = drawCover;
