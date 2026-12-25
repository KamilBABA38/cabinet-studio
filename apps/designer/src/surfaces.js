/* The wood floors that are drawn by the app itself: what colour is where. Pure and unit-tested; view3d.js
   makes pictures of them, core.js the small ones on the buttons. Countertops: stones.js. */
import { fbm, noise } from './noise.js';
import { chance, herringbone } from './tiles.js';

const ss = (a, b, x) => {
  x = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
/* The wood of the herringbone floor */
export const HERRING_OAK = [189, 157, 114];
/* Boards of 4 1/2 by 22 1/2 inches */
export const BOARDS = herringbone(4.5, 5, 10, 2);
/* A floor of oak boards laid in a herringbone. tone: the colour of the wood, 0 to 255. */
export function herringWood(tone) {
  const p = BOARDS,
    [w, h] = p.size,
    S = noise(64, 281),
    R = fbm(8, 3, 283),
    q = [0, 0, 0, 0, 0, 0],
    c = Math.SQRT1_2,
    J = 0.05;
  return (u, v, o) => {
    const x = u * w,
      y = v * h;
    p.at(x, y, q);
    const dx = x - q[0],
      dy = y - q[1],
      /* along the board and across it */
      a = (dx + (q[5] ? dy : -dy)) * c,
      b = (dx - (q[5] ? dy : -dy)) * c,
      r = chance(p, q[0], q[1], 0),
      s = chance(p, q[0], q[1], 1),
      /* rings of the tree, long drawn out, and the pores in them */
      ring = Math.sin(9 * (b * 0.9 + 1.6 * R(a * 0.012 + r, b * 0.05 + s)) + 6.28 * s),
      pore = S(a * 0.02 + s, b * 0.13 + r),
      pore2 = S(a * 0.04 + r, b * 0.24 + s),
      k = 1 + (r - 0.5) * 0.17 + 0.022 * ring + 0.05 * pore + 0.045 * pore2,
      joint = ss(J, J * 0.4, q[2]);
    for (let i = 0; i < 3; i++) o[i] = tone[i] * k * (1 - 0.55 * joint);
  };
}

/* The colour of a stone from far away */
export function mean(at, n = 40) {
  const s = [0, 0, 0],
    o = [0, 0, 0];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      at((i + 0.37) / n, (j + 0.61) / n, o);
      for (let k = 0; k < 3; k++) s[k] += o[k] / (n * n);
    }
  return s;
}
