/* Tiles for the backsplash and the floor: their patterns, colours and grout. Pure and unit-tested.
   A pattern repeats every `size` inches. at(x, y, o) says which tile is at a point of it, in inches:
   o = [x and y of the middle of that tile, inches to its edge, the direction of that edge (x, y)]. */
import { isColor } from './paints.js';

/* Which of two edges is nearest; exactly in the middle it is one of them, never none */
const side = (v) => (v < 0 ? -1 : 1);

/* Straight rows of tiles w x h; off: how far every second row is moved, in parts of a tile */
function rows(w, h, nx, ny, off = 0) {
  return {
    size: [w * nx, h * ny],
    at(x, y, o) {
      const j = Math.floor(y / h),
        s = j % 2 ? off * w : 0,
        i = Math.floor((x + s) / w),
        cx = (i + 0.5) * w - s,
        cy = (j + 0.5) * h,
        dx = x - cx,
        dy = y - cy,
        mx = w / 2 - Math.abs(dx),
        my = h / 2 - Math.abs(dy);
      o[0] = cx;
      o[1] = cy;
      o[2] = Math.min(mx, my);
      o[3] = mx < my ? side(dx) : 0;
      o[4] = mx < my ? 0 : side(dy);
    },
  };
}
/* Tiles of w x (l * w) that meet at right angles, turned so that the zigzag goes up. o[5]: 1 for the
   ones that go up to the right */
export function herringbone(w, l, nx, ny) {
  const q = Math.SQRT1_2,
    p = 2 * l;
  return {
    size: [(w / q) * nx, ((l * w) / q) * ny],
    at(x, y, o) {
      const u = ((x + y) * q) / w,
        v = ((x - y) * q) / w,
        i = Math.floor(u),
        j = Math.floor(v),
        k = (((i - j) % p) + p) % p,
        lies = k < l,
        /* the middle of the tile, and from there to the point */
        cu = lies ? i - k + l / 2 : i + 0.5,
        cv = lies ? j + 0.5 : j - (p - 1 - k) + l / 2,
        du = u - cu,
        dv = v - cv,
        mu = (lies ? l / 2 : 0.5) - Math.abs(du),
        mv = (lies ? 0.5 : l / 2) - Math.abs(dv),
        eu = mu < mv ? side(du) : 0,
        ev = mu < mv ? 0 : side(dv);
      o[0] = (cu + cv) * w * q;
      o[1] = (cu - cv) * w * q;
      o[2] = Math.min(mu, mv) * w;
      o[3] = (eu + ev) * q;
      o[4] = (eu - ev) * q;
      o[5] = lies ? 1 : 0;
    },
  };
}
/* Hexagons or circles, a inches wide, in rows that fit into each other */
function combs(a, nx, ny, round = false) {
  const r = (a * Math.sqrt(3)) / 2;
  return {
    size: [a * nx, r * ny],
    at(x, y, o) {
      let best = Infinity,
        dx = 0,
        dy = 0;
      const j0 = Math.floor(y / r);
      for (let j = j0; j < j0 + 2; j++) {
        const s = j % 2 ? 0.5 : 0,
          cx = (Math.round(x / a - s) + s) * a,
          cy = j * r,
          d = (x - cx) ** 2 + (y - cy) ** 2;
        if (d < best) {
          best = d;
          o[0] = cx;
          o[1] = cy;
          dx = x - cx;
          dy = y - cy;
        }
      }
      if (round) {
        const d = Math.sqrt(best);
        o[2] = a / 2 - d;
        o[3] = d ? dx / d : 0;
        o[4] = d ? dy / d : 0;
        return;
      }
      const c = Math.sqrt(3) / 2,
        N = [
          [1, 0],
          [0.5, c],
          [-0.5, c],
        ];
      let far = -1;
      for (const [nx2, ny2] of N) {
        const d = dx * nx2 + dy * ny2,
          m = Math.abs(d);
        if (m <= far) continue;
        far = m;
        o[3] = nx2 * side(d);
        o[4] = ny2 * side(d);
      }
      o[2] = a / 2 - far;
    },
  };
}

/* Squares of w that stand on a corner */
function diamonds(w, nx, ny) {
  const q = Math.SQRT1_2;
  return {
    size: [(w / q) * nx, (w / q) * ny],
    at(x, y, o) {
      const u = ((x + y) * q) / w,
        v = ((x - y) * q) / w,
        cu = Math.floor(u) + 0.5,
        cv = Math.floor(v) + 0.5,
        mu = 0.5 - Math.abs(u - cu),
        mv = 0.5 - Math.abs(v - cv),
        eu = mu < mv ? side(u - cu) : 0,
        ev = mu < mv ? 0 : side(v - cv);
      o[0] = (cu + cv) * w * q;
      o[1] = (cu - cv) * w * q;
      o[2] = Math.min(mu, mv) * w;
      o[3] = (eu + ev) * q;
      o[4] = (eu - ev) * q;
    },
  };
}
/* Upright tiles w wide and h high with a point at both ends, in rows that fit into each other */
function pickets(w, h, nx, ny) {
  const q = Math.SQRT1_2,
    r = h - w / 2;
  return {
    size: [w * nx, r * ny],
    at(x, y, o) {
      let best = -Infinity;
      const j0 = Math.floor(y / r);
      for (let j = j0; j < j0 + 2; j++) {
        const s = j % 2 ? 0.5 : 0,
          cx = (Math.round(x / w - s) + s) * w,
          cy = j * r,
          dx = x - cx,
          dy = y - cy,
          mx = w / 2 - Math.abs(dx),
          my = (h / 2 - Math.abs(dx) - Math.abs(dy)) * q,
          m = Math.min(mx, my);
        if (m <= best) continue;
        best = m;
        o[0] = cx;
        o[1] = cy;
        o[2] = m;
        o[3] = mx < my ? side(dx) : side(dx) * q;
        o[4] = mx < my ? 0 : side(dy) * q;
      }
    },
  };
}

/* joint: the width of the grout in inches. tilt, wob: how uneven the tiles are; vary: how much their colours
   differ; rough: from a mirror (0) to matt (1). hand: how far the edges of handmade tiles
   wander, in inches; stone: they look like cut stone */
const GLOSSY = { joint: 0.15, rough: 0.07, tilt: 0.022, vary: 0.035, wob: 0.012 },
  MATT = { joint: 0.2, rough: 0.24, tilt: 0.004, vary: 0.03, wob: 0.002 };
export const PATTERNS = {
  splash: {
    subway: { name: 'Subway tile', ...rows(6, 3, 4, 8, 0.5), ...GLOSSY },
    long: { name: 'Long subway tile 3×12', ...rows(12, 3, 2, 8, 0.5), ...GLOSSY },
    stack: { name: 'Stacked tile 2×8', ...rows(8, 2, 3, 12), ...GLOSSY },
    vertical: { name: 'Vertical tile 2×8', ...rows(2, 8, 12, 3), ...GLOSSY },
    hand: {
      name: 'Handmade glossy tile 2½×8',
      ...rows(8, 2.5, 4, 12, 0.5),
      ...GLOSSY,
      tilt: 0.05,
      vary: 0.16,
      wob: 0.075,
      hand: 0.09,
    },
    herring: { name: 'Herringbone tile 2×6', ...herringbone(2, 3, 12, 4), ...GLOSSY },
    square: {
      name: 'Handmade tile 4×4',
      ...rows(4, 4, 8, 8),
      ...GLOSSY,
      tilt: 0.05,
      vary: 0.13,
      wob: 0.04,
    },
    hex: { name: 'Hexagon tile 3"', ...combs(3, 8, 10), ...GLOSSY, rough: 0.2 },
    penny: { name: 'Penny round tile', ...combs(1, 16, 18, true), ...GLOSSY, joint: 0.12 },
    picket: { name: 'Picket tile 3×12', ...pickets(3, 12, 10, 2), ...GLOSSY },
    diamond: { name: 'Diamond tile 4×4', ...diamonds(4, 5, 5), ...GLOSSY },
    mosaic: { name: 'Mosaic tile 2×2', ...rows(2, 2, 12, 12), ...GLOSSY, vary: 0.09 },
    large: { name: 'Large tile 12×24', ...rows(24, 12, 2, 4, 0.5), ...MATT, joint: 0.13 },
  },
  floor: {
    tile: { name: 'Tile', ...rows(24, 24, 2, 2), ...MATT },
    long: { name: 'Tile 12×24', ...rows(24, 12, 2, 4, 0.5), ...MATT },
    check: { name: 'Checkered tile 12×12', ...rows(12, 12, 4, 4), ...MATT, two: 12 },
    hex: { name: 'Hexagon tile 8"', ...combs(8, 6, 6), ...MATT },
    herring: { name: 'Herringbone tile 4×12', ...herringbone(4, 3, 9, 3), ...MATT },
    stone: {
      name: 'Large stone tile 24×48',
      ...rows(48, 24, 2, 4, 0.5),
      ...MATT,
      joint: 0.13,
      rough: 0.34,
      stone: 1,
      usual: ['#cbbfaa', '#a89f8f'],
    },
  },
};
/* Where P.style keeps the colours, and what they are when nothing was chosen */
export const KEYS = {
  splash: { tile: 'tile', grout: 'grout', usual: ['#f1f0eb', '#cfcdc7'] },
  floor: { tile: 'ftile', grout: 'fgrout', usual: ['#d3d1cb', '#a9a7a1'] },
};
export const COLORS = [
  ['#f1f0eb', 'White'],
  ['#e8e2d5', 'Off-white'],
  ['#e9dfc9', 'Cream'],
  ['#d6c4a3', 'Sand'],
  ['#c2b8a8', 'Greige'],
  ['#d3d1cb', 'Light gray'],
  ['#9a9c9c', 'Gray'],
  ['#46494c', 'Charcoal'],
  ['#1d1e20', 'Black'],
  ['#a3ae95', 'Sage green'],
  ['#3f5a4a', 'Dark green'],
  ['#c9dbd0', 'Seafoam'],
  ['#3d7377', 'Teal'],
  ['#b4c8d2', 'Sky blue'],
  ['#5f7f99', 'Blue'],
  ['#27384f', 'Navy'],
  ['#dcb9ab', 'Blush'],
  ['#b0653f', 'Terracotta'],
];
export const GROUTS = [
  ['#efeee9', 'White'],
  ['#cfcdc7', 'Light gray'],
  ['#cdbfa5', 'Beige'],
  ['#989794', 'Gray'],
  ['#4c4d4f', 'Charcoal'],
  ['#232425', 'Black'],
];
const light = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255);
};
/* The tile that P.style asks for on the 'splash' or the 'floor': its pattern and colours, or null when
   there is something else. other: the second colour of a checkered floor. */
export function tileOf(style, kind) {
  const v = style[kind],
    k = KEYS[kind],
    p = Object.hasOwn(PATTERNS[kind], v ?? '') && PATTERNS[kind][v];
  if (!p) return null;
  const own = isColor(style[k.tile]),
    usual = p.usual ?? k.usual,
    tile = own ? style[k.tile].toLowerCase() : usual[0];
  return {
    ...p,
    id: v,
    tile,
    own,
    grout: isColor(style[k.grout])
      ? style[k.grout].toLowerCase()
      : light(tile) > 90
        ? usual[1]
        : '#77777a',
    other: light(tile) > 120 ? '#2b2c2e' : '#efece4',
  };
}
export const colorName = (hex, list = COLORS) =>
  list.find((c) => c[0] === hex)?.[1] ?? 'Custom color';
/* A number from 0 to 1 for a tile, the same in every repeat. n: which one */
export function chance(p, cx, cy, n) {
  const at = (v, w) => {
      const r = ((v % w) + w) % w;
      return w - r < 0.01 ? 0 : Math.round(r * 16);
    },
    s =
      Math.sin(at(cx, p.size[0]) * 12.9898 + at(cy, p.size[1]) * 78.233 + n * 37.719) * 43758.5453;
  return s - Math.floor(s);
}
