import { BOARD_H, BOARD_W } from '../physics/World';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Insets { t: number; r: number; b: number; l: number }
export interface Layout {
  mode: 'land' | 'port';
  scale: number;
  ox: number;
  oy: number;
  /** board including its frame */
  board: Rect;
  topL: Rect;
  topR: Rect;
  tray: Rect;
  actions: Rect;
  /** tray cell size and columns */
  cell: number;
  cols: number;
  /** text scale that really fits this screen */
  u: number;
}

const FRAME = 20;
const BW = BOARD_W + FRAME * 2;
const BH = BOARD_H + FRAME * 2;
const GAP = 8;

/**
 * Places the board and the four HUD blocks so that they never touch, for any screen.
 * `items` is the number of different parts in the tray, `u` the text size setting (1 to 1.3).
 */
export function computeLayout(W: number, H: number, ins: Insets, u: number, items: number): Layout {
  const land = landscape(W, H, ins, u, items);
  const port = portrait(W, H, ins, u, items);
  return land.scale >= port.scale ? land : port;
}

function landscape(W: number, H: number, ins: Insets, u: number, items: number): Layout {
  const small = H < 480;
  const minSide = (small ? 150 : 176) * Math.min(u, 1.15);
  const aw = W - ins.l - ins.r;
  const ah = H - ins.t - ins.b;
  const pad = small ? 5 : 10;
  const scale = Math.max(0.1, Math.min((ah - pad * 2) / BH, (aw - minSide * 2 - GAP * 4) / BW));
  const bw = BW * scale;
  const bh = BH * scale;
  const board = { x: ins.l + (aw - bw) / 2, y: ins.t + (ah - bh) / 2, w: bw, h: bh };
  const side = (aw - bw) / 2 - GAP * 2;
  const pw = Math.min(side, (small ? 240 : 290) * u);
  const lx = ins.l + GAP + (side - pw) / 2;
  const rx = board.x + bw + GAP + (side - pw) / 2;
  const top = ins.t + pad;
  const bottom = H - ins.b - pad;
  const topH = (small ? 48 : 74) * u;
  const statH = (small ? 70 : 96) * u;
  const ty = top + topH + GAP;
  const room = bottom - ty;
  const { cell, cols, rows } = cells(pw, room, small ? 66 : 92 * Math.min(u, 1.1), items);
  const ay = top + statH + GAP;
  return {
    mode: 'land', scale, ox: board.x + FRAME * scale, oy: board.y + FRAME * scale, board,
    topL: { x: lx, y: top, w: pw, h: topH },
    tray: { x: lx, y: ty, w: pw, h: Math.min(room, rows * cell + 20) },
    topR: { x: rx, y: top, w: pw, h: statH },
    actions: { x: rx, y: ay, w: pw, h: bottom - ay },
    cell, cols, u: Math.min(u, pw / 170),
  };
}

function portrait(W: number, H: number, ins: Insets, u: number, items: number): Layout {
  const aw = W - ins.l - ins.r;
  const pad = 8;
  const k = Math.min(u, aw / 340);
  const topH = 50 * k;
  // tall phones: the board is limited by width, so spend the spare height on bigger controls
  const spare = H - ins.t - ins.b - ((aw - 8) / BW) * BH - 230 * k;
  const roomy = 1 + Math.max(0, Math.min(0.28, spare / 500));
  const actH = 62 * k * roomy;
  const top = ins.t + 6;
  const actY = H - ins.b - 8 - actH;
  const inner = Math.min(aw - pad * 2, 640);
  const x0 = ins.l + (aw - inner) / 2;
  const want = 62 * k * roomy;
  const one = cells(inner, want + 20, want, items);
  const tray = one.rows === 1 && one.cell >= 46 ? one : cells(inner, 2 * 54 * k + 20, 54 * k, items);
  const trayH = tray.rows * tray.cell + 18;
  const trayY = actY - GAP - trayH;
  const free = trayY - GAP - (top + topH + GAP);
  const scale = Math.max(0.1, Math.min((aw - 8) / BW, free / BH));
  const bw = BW * scale;
  const bh = BH * scale;
  const board = { x: ins.l + (aw - bw) / 2, y: top + topH + GAP + (free - bh) / 2, w: bw, h: bh };
  const lw = Math.round(inner * 0.53);
  return {
    mode: 'port', scale, ox: board.x + FRAME * scale, oy: board.y + FRAME * scale, board,
    topL: { x: x0, y: top, w: lw, h: topH },
    topR: { x: x0 + lw + 6, y: top, w: inner - lw - 6, h: topH },
    tray: { x: x0, y: trayY, w: inner, h: trayH },
    actions: { x: x0, y: actY, w: inner, h: actH },
    cell: tray.cell, cols: tray.cols, u: k,
  };
}

/** Largest square cell (up to `want`) that fits all items into w x h. */
function cells(w: number, h: number, want: number, items: number): { cell: number; cols: number; rows: number } {
  const n = Math.max(1, items);
  for (let c = Math.floor(want); c > 30; c--) {
    const cols = Math.max(1, Math.floor((w - 16) / c));
    const rows = Math.ceil(n / cols);
    if (rows * c + 18 <= h) return { cell: c, cols: Math.min(cols, n), rows };
  }
  const cols = Math.max(1, Math.floor((w - 16) / 30));
  return { cell: 30, cols: Math.min(cols, n), rows: Math.ceil(n / cols) };
}
