export type PartType =
  | 'ramp' | 'funnel' | 'chute' | 'splitter' | 'bumper' | 'gate'
  | 'magnet' | 'belt' | 'fan' | 'tramp' | 'prism' | 'reverse';

/** Position in 24 px grid cells, rotation in 15 degree steps, colour only for gates. */
export interface Part {
  t: PartType;
  c: number;
  x: number;
  y: number;
  r: number;
}

export interface HopperDef {
  /** grid column */
  x: number;
  n: number;
  /** colour digits repeated to length n */
  pat: string;
  mix?: boolean;
}

export interface BinDef {
  /** grid columns */
  x: number;
  w: number;
  c: number;
  n: number;
}

/** Wooden bar in grid cells: x1, y1, x2, y2 */
export type WallDef = [number, number, number, number];
export type PackedPart = [PartType, number, number, number, number];

export interface LevelDef {
  id: number;
  ch: number;
  name: string;
  hoppers: HopperDef[];
  bins: BinDef[];
  walls: WallDef[];
  /** inventory: part key ("ramp", "gate2") to count. The sum is the part budget. */
  parts: Record<string, number>;
  seed: number;
  time: number;
  /** verified three-star machine, also used for hints */
  sol: PackedPart[];
}

export const unpack = (p: PackedPart): Part => ({ t: p[0], c: p[1], x: p[2], y: p[3], r: p[4] });
export const pack = (p: Part): PackedPart => [p.t, p.c, p.x, p.y, p.r];
export const partKey = (p: { t: PartType; c: number }): string => (p.t === 'gate' ? 'gate' + p.c : p.t);
export const parseKey = (k: string): { t: PartType; c: number } =>
  k.startsWith('gate') ? { t: 'gate', c: Number(k[4]) } : { t: k as PartType, c: -1 };
export const budgetOf = (l: LevelDef): number => Object.values(l.parts).reduce((a, b) => a + b, 0);
export const totalOf = (l: LevelDef): number => l.bins.reduce((a, b) => a + b.n, 0);
