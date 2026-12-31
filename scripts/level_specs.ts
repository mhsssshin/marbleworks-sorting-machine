import { BinDef, HopperDef, WallDef } from '../src/game/types';

/**
 * The 80 level layouts. Each line is a puzzle: hoppers, boxes, wooden obstacles and the part tray.
 * `npm run levels` proves every one with a simulated three-star machine and writes levels.json.
 *
 * hopper  "x:count:pattern"   trailing ~ shuffles the pattern
 * box     "colour x width"    e.g. "R1-5"; counts are derived unless given as "R1-5=40"
 * parts   "r3 f1 gR"          r ramp, f funnel, c chute, s splitter, b bumper, m magnet, l belt,
 *                             n fan, t trampoline, p prism, v reverse gate, gR..gP colour gates
 */
export interface Spec {
  name: string;
  hoppers: HopperDef[];
  bins: BinDef[];
  walls: WallDef[];
  parts: Record<string, number>;
}

const COLORS = 'RBYGP';
const KEYS: Record<string, string> = {
  r: 'ramp', f: 'funnel', c: 'chute', s: 'splitter', b: 'bumper', m: 'magnet',
  l: 'belt', n: 'fan', t: 'tramp', p: 'prism', v: 'reverse',
};

function L(name: string, hop: string, box: string, tray: string, ...walls: WallDef[]): Spec {
  const hoppers = hop.split(' ').map((h): HopperDef => {
    const [x, n, p] = h.split(':');
    const mix = p.endsWith('~');
    const pat = [...p.replace('~', '')].map((c) => COLORS.indexOf(c)).join('');
    return mix ? { x: Number(x), n: Number(n), pat, mix } : { x: Number(x), n: Number(n), pat };
  });
  const count = [0, 0, 0, 0, 0];
  for (const h of hoppers) for (let i = 0; i < h.n; i++) count[Number(h.pat[i % h.pat.length])]++;
  const bins = box.split(' ').map((b): BinDef => {
    const m = /^([RBYGP])(\d+)-(\d+)(?:=(\d+))?$/.exec(b);
    if (!m) throw new Error(name + ': bad box ' + b);
    const c = COLORS.indexOf(m[1]);
    return { x: Number(m[2]), w: Number(m[3]), c, n: m[4] ? Number(m[4]) : count[c] };
  });
  const parts: Record<string, number> = {};
  for (const t of tray.split(' ')) {
    if (t[0] === 'g') parts['gate' + COLORS.indexOf(t[1])] = Number(t[2] ?? 1);
    else parts[KEYS[t[0]]] = Number(t[1] ?? 1);
  }
  return { name, hoppers, bins, walls, parts };
}

export const CHAPTERS: Spec[][] = [
  // 1. The Bench: ramps and funnels, one colour per hopper
  [
    // every level of this chapter has a funnel in the tray as a second way to solve it (tests/unit/feedback.test.ts)
    L('First Drop', '9:24:R', 'R12-9', 'r2 f1'),
    L('Two Taps', '9:10:R 17:10:B', 'R2-6 B18-6', 'r3 f1'),
    L('Same Side', '5:15:R 12:15:B', 'R10-6 B18-6', 'r3 f1'),
    L('Little Shelf', '13:30:R', 'R3-6', 'r3 f1', [9, 14, 15, 14]),
    L('Crossed Wires', '7:20:R 19:20:B', 'B2-6 R18-6', 'r5 f1'),
    L('Squeeze', '6:20:R 20:20:B', 'R9-4 B13-4', 'r3 f1'),
    L('Long Way Down', '3:20:R 23:20:B', 'R16-5 B5-5', 'r5 f1', [13, 6, 13, 12]),
    L('Pocket Change', '4:20:R 22:20:B', 'B4-3 R19-3', 'r5 f2', [10, 16, 16, 16]),
  ],
  // 2. Split Decision: splitters, bumpers, chutes
  [
    L('Fork', '13:40:RB', 'R4-6 B16-6', 'r1 s1 c1'),
    L('Other Hand', '13:40:RB', 'B1-5 R20-5', 'r2 s1 c1'),
    L('Off Centre', '7:40:RB', 'R2-5 B17-6', 's1 r3'),
    L('Third Wheel', '10:40:RB 23:20:Y', 'R1-5 Y11-4 B19-5', 's1 r4 b1'),
    L('Bumper Crop', '13:60:RB', 'R1-4 B21-4', 's1 r2 b2', [10, 18, 16, 18]),
    L('Twice Split', '13:60:RBRY', 'R2-6 B11-5 Y19-5', 's2 r3'),
    L('Swap Meet', '8:30:RB 18:30:YB', 'R1-5 B10-6 Y20-5', 's2 r2 c1'),
    L('Round the Post', '13:60:RYBY', 'Y3-5 R12-4 B19-4', 's2 r3 b1', [13, 17, 13, 20]),
    L('Double Fork', '7:40:RB 19:40:BY', 'R1-5 B10-6 Y20-5', 's2 r3 c1'),
    L('Skylight', '4:40:RB 22:30:Y', 'Y2-5 R10-5 B18-5', 's1 r4 c1', [13, 5, 13, 10]),
    L('Three Streams', '4:26:R 13:26:B 22:26:Y', 'Y1-5 R10-5 B20-5', 'r5 c2'),
    L('Split Decision', '13:80:RBYB', 'B1-6 R11-4 Y19-5', 's2 r3 f1', [8, 20, 10, 20]),
  ],
  // 3. Color Code: gates and magnets, shuffled streams
  [
    L('Pass Key', '6:40:RB~', 'R3-6 B15-7', 'gR1 r2'),
    L('Blue Door', '18:60:RB~', 'R4-7 B17-5', 'gB1 r2'),
    L('Two Doors', '4:60:RBY~', 'R2-5 B10-5 Y18-6', 'gR1 gB1 r2'),
    L('Right to Left', '22:60:RBY~', 'B2-5 Y11-5 R20-5', 'gR1 gY1 r2'),
    L('Pulling Power', '13:60:RB~', 'R1-5 B20-5', 'gR1 m1 r3'),
    L('Centre Pour', '13:80:RGB~', 'G1-6 R11-4 B19-6', 'gR1 gG1 r3'),
    L('Full Spectrum', '3:80:RBYG~', 'R1-5 B7-5 Y13-5 G19-6', 'gR1 gB1 gY1 r2'),
    L('Mirror Spectrum', '23:80:RBYG~', 'G1-6 Y8-5 B14-5 R20-5', 'gR1 gB1 gY1 r2'),
    L('Two Mixers', '6:40:RB~ 20:40:YG~', 'R1-5 B7-5 Y14-5 G20-5', 'gR1 gG1 r3'),
    L('Wrong Order', '3:80:RBYG~', 'B1-5 G7-5 R13-5 Y19-6', 'gB1 gG1 gR1 r2'),
    L('Shelf Life', '13:100:RB~', 'B2-6 R18-6', 'gR1 gB1 r3', [10, 12, 16, 12]),
    L('Magnet School', '5:50:RY~ 21:50:B', 'B2-5 R10-5 Y18-6', 'gR1 m2 r3'),
    L('Swap Doors', '6:50:RB~ 20:50:RB~', 'R2-6 B18-6', 'gR1 gB1 r4'),
    L('Tight Boxes', '3:100:RBYG~', 'R2-3 B9-3 Y15-3 G21-4', 'gR1 gB1 gY1 r2 f1'),
    L('Middle Man', '11:120:RBYG~', 'R1-5 B7-5 Y14-5 G20-5', 'gR1 gB1 gY1 gG1 r3 m1'),
    L('Color Match','4:60:RBY~ 22:60:GBY~', 'R1-5 Y7-5 B14-5 G20-5', 'gR1 gY1 gB1 gG1 r3'),
  ],
  // 4. Overclock: belts, fans, trampolines, two-stage sorting
  [
    L('Conveyor', '4:40:R', 'R18-6', 'l3 r1'),
    L('Moving Walkway', '4:40:RB~', 'R2-5 B19-6', 'gR1 l2 r1'),
    L('Updraft', '6:40:R', 'R17-6', 'n2 r2', [12, 13, 12, 25]),
    L('Crosswind', '8:40:R 18:40:B', 'B2-6 R18-6', 'n2 r4'),
    L('Springboard', '5:40:R', 'R18-6', 't2 r2', [13, 17, 13, 25]),
    L('Bounce House', '4:40:B 22:40:Y', 'Y3-6 B17-6', 't2 r4', [13, 18, 13, 25]),
    L('Two Storeys', '4:80:RBY~', 'R2-5 Y10-5 B19-6', 'gR1 gY1 l2 r1', [8, 15, 14, 15]),
    L('Return Belt', '21:80:RBG~', 'B1-5 G10-5 R19-5', 'gR1 gG1 l2 r2', [12, 14, 18, 14]),
    L('Wind Tunnel', '13:80:RB~', 'B1-5 R20-5', 'gR1 n2 r3'),
    L('Factory Floor', '3:100:RBYG~', 'R1-5 B7-5 Y13-5 G19-6', 'gR1 gB1 gY1 l2 r2', [13, 9, 18, 9]),
    L('Over the Wall', '6:50:RY~ 20:40:B', 'R2-5 B10-5 Y19-5', 'gR1 t1 l1 r3', [17, 17, 17, 25]),
    L('Split Shift', '20:80:RBYB', 'B1-5 R11-4 Y19-5', 's2 l1 r3', [11, 19, 16, 19]),
    L('Night Express', '3:60:RB~ 23:60:YG~', 'Y1-5 R7-5 G14-5 B20-5', 'gR1 gG1 l2 r3'),
    L('Trampoline Act', '8:60:RB~ 21:40:Y', 'R4-5 Y11-5 B19-5', 'gR1 t2 r3', [9, 20, 9, 25]),
    L('Double Decker', '13:120:RBYG~', 'G1-5 R7-5 B14-5 Y20-5', 'gR1 gB1 gG1 l2 r2', [2, 12, 7, 12]),
    L('Jet Stream', '4:60:RB~ 22:60:RY~', 'B1-4 Y8-4 R20-5', 'gB1 gY1 n1 r4'),
    L('Gear Change', '13:120:RBYG~', 'Y1-5 G7-5 R14-5 B20-5', 'gR1 gG1 gY1 l1 m1 r3'),
    L('Obstacle Course', '3:120:RBY~', 'R3-5 B11-5 Y19-5', 'gR1 gB1 l1 r3', [8, 11, 12, 11], [16, 17, 19, 17]),
    L('Overclock', '4:80:RBYG~ 22:80:GYBR~', 'R1-5 B7-5 Y14-5 G20-5', 'gR2 gB1 gY1 gG2 l1 r3'),
  ],
  // 5. The Works: prisms, reverse gates, five colours
  [
    L('White Light', '13:40:P', 'R3-6=40 B17-6=40', 'p1 r3'),
    L('Green Glass', '13:40:G', 'B3-6=40 Y17-6=40', 'p1 r3'),
    L('Opposite Day', '8:60:R', 'G14-7=60', 'v1 r3'),
    L('Two Faced', '13:80:RY', 'R4-6=40 B16-6=40', 's1 v1 r3'),
    L('Double Glazing', '7:30:P 19:30:G', 'R1-5=30 B10-6=60 Y20-5=30', 'p2 r4'),
    L('Five Alive', '2:100:RBYGP~', 'R1-4 B6-4 Y11-4 G16-4 P21-4', 'gR1 gB1 gY1 gG1 r3'),
    L('Reverse Engineer', '6:80:RB~', 'G2-6=40 B16-6=40', 'gR1 v1 r3'),
    L('Purple Rain', '5:80:PY~', 'R1-5=40 B9-5=40 Y19-5=40', 'gY1 p1 r4'),
    L('Color Swap','6:60:R 20:60:G', 'G2-6=60 R18-6=60', 'v2 r3', [13, 8, 13, 20]),
    L('Spectrum Shelf', '23:120:RBYGP~', 'P1-4 G6-4 Y11-4 B16-4 R21-4', 'gR1 gB1 gY1 gG1 r3', [9, 8, 13, 8]),
    L('Prism Break', '17:60:PB', 'R1-5=30 B18-6=60', 's1 p1 r4'),
    L('Inside Out', '4:60:RG~ 22:60:B', 'G2-5=30 R8-5=30 Y17-6=60', 'gR1 v2 r4'),
    L('Clockwork', '13:120:RBYB', 'R1-4 B11-4 Y21-4', 's2 l1 m1 r3', [5, 18, 8, 18]),
    L('Cathedral', '5:50:P 21:50:RB~', 'R2-5=75 B19-5=75', 'p1 gB1 l1 r5'),
    L('Second Hand', '3:120:RBYG~', 'G1-5=30 B7-5=30 Y13-5=30 R19-6=30', 'gR1 gB1 gY1 v2 r3'),
    L('High Wire', '6:60:RP~ 21:60:Y', 'P1-5 Y10-5 R19-5', 'gR1 t1 n1 r4', [8, 17, 8, 25]),
    L('Kaleidoscope', '13:80:GP~', 'Y1-5=40 B10-6=80 R20-5=40', 'gG1 gP1 p2 r4'),
    L('Five Doors Down', '13:150:RBYGP~', 'Y1-4 R6-4 P11-4 B16-4 G21-4', 'gR1 gB1 gY1 gG1 gP1 r3'),
    L('Parallel Lines', '4:80:RB~ 22:80:YP~', 'Y1-5 R7-5 P14-5 B20-5', 'gR1 gB1 gY1 gP1 r3 m1'),
    L('Upcycle', '5:100:RY~ 21:60:G', 'G1-5=50 Y10-5=50 R19-5=60', 'gR1 v2 r4', [13, 5, 13, 12]),
    L('Factory Reset', '13:160:RBYG~', 'R1-5 G7-5 B14-5 Y20-5', 'gR1 gB1 gY1 gG1 l2 r2', [11, 10, 15, 10]),
    L('Light Show', '10:80:PG~', 'R1-5=40 B9-7=80 Y19-6=40', 'gP1 gG1 p2 r4 f1'),
    L('Grand Central', '4:90:RBP~ 22:90:YGP~', 'R1-4 B6-4 P11-4 G16-4 Y21-4', 'gR1 gB1 gP2 gY1 gG1 r2'),
    L('Master Class', '13:180:RBYGP~', 'G1-4 B6-4 R11-4 P16-4 Y21-4', 'gR1 gB1 gY1 gG1 gP1 l1 r2', [3, 11, 7, 11]),
    L('The Works', '4:100:RBY~ 22:100:PGY~', 'R1-4 B6-4 Y11-4 G16-4 P21-4', 'gR1 gB1 gY1 gG1 gP1 l1 r4'),
  ],
];
