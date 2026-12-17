import { PART_TYPES, PARTS } from './Parts';
import { Part } from './types';

/**
 * Blueprint code: "M" + base64url of packed bits.
 * header: level id (7) + part count (5) + checksum (8)
 * part:   type (4) colour (3) x (5) y (5) rotation (5) = 22 bits
 */
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const checksum = (bits: string): number => {
  let h = 17;
  for (let i = 0; i < bits.length; i++) h = (h * 31 + (bits.charCodeAt(i) & 1) + i) & 0xff;
  return h;
};
const bin = (v: number, n: number): string => v.toString(2).padStart(n, '0');

export function encodeBlueprint(levelId: number, parts: readonly Part[]): string {
  let body = '';
  for (const p of parts)
    body += bin(PART_TYPES.indexOf(p.t), 4) + bin(p.t === 'gate' ? p.c : 7, 3) + bin(p.x, 5) + bin(p.y, 5) + bin(p.r, 5);
  const head = bin(levelId, 7) + bin(parts.length, 5);
  let bits = head + bin(checksum(head + body), 8) + body;
  while (bits.length % 6) bits += '0';
  let out = 'M';
  for (let i = 0; i < bits.length; i += 6) out += ABC[parseInt(bits.slice(i, i + 6), 2)];
  return out;
}

export function decodeBlueprint(code: string): { level: number; parts: Part[] } | null {
  const c = code.trim();
  if (!/^M[A-Za-z0-9_-]{4,130}$/.test(c)) return null;
  let bits = '';
  for (const ch of c.slice(1)) bits += bin(ABC.indexOf(ch), 6);
  const u = (at: number, n: number): number => parseInt(bits.slice(at, at + n), 2);
  const level = u(0, 7);
  const n = u(7, 5);
  const body = bits.slice(20, 20 + n * 22);
  if (body.length !== n * 22 || bits.length - 20 - n * 22 >= 6 || u(12, 8) !== checksum(bits.slice(0, 12) + body)) return null;
  const parts: Part[] = [];
  for (let i = 0; i < n; i++) {
    const at = 20 + i * 22;
    const t = PART_TYPES[u(at, 4)];
    const color = u(at + 4, 3);
    const r = u(at + 17, 5);
    if (!t || !PARTS[t] || r > 23 || (t === 'gate' && color > 4)) return null;
    parts.push({ t, c: t === 'gate' ? color : -1, x: u(at + 7, 5), y: u(at + 12, 5), r });
  }
  return { level, parts };
}
