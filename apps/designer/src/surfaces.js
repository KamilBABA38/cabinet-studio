/* Countertop stones and wood floors that are drawn by the app itself: what colour is where. Pure and
   unit-tested; view3d.js makes pictures of them, core.js the small ones on the buttons.
   Everything repeats after `size` inches without a seam: noise() repeats after 1, so only whole
   numbers of u and v may go into it. */
import { fbm, noise } from './noise.js';
import { chance, herringbone } from './tiles.js';

const ss = (a, b, x) => {
  x = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
const mix = (o, c, k) => {
  for (let i = 0; i < 3; i++) o[i] += (c[i] - o[i]) * k;
};
/* Veins run in long lines: s goes up by a whole number over the picture, a vein is where it is whole.
   1 in the middle of the vein, 0 from w on */
const vein = (s, w) => Math.max(0, 1 - Math.abs(s - Math.round(s)) / w);
/* A smooth field f as a table of n x n values, for the large pictures of the 3D view: much faster */
export function table(f, n = 512) {
  const m = n + 1,
    t = new Float32Array(m * m);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) t[j * m + i] = f(i / n, j / n);
  return (u, v) => {
    const x = (u - Math.floor(u)) * n,
      y = (v - Math.floor(v)) * n,
      i = x | 0,
      j = y | 0,
      a = x - i,
      k = j * m + i,
      l = k + m,
      p = t[k] + (t[k + 1] - t[k]) * a;
    return p + (t[l] + (t[l + 1] - t[l]) * a - p) * (y - j);
  };
}
/* A number from 0 to 1 for cell (i, j) of n x n */
const dice = (i, j, n, sd) => {
  const a = ((i % n) + n) % n,
    b = ((j % n) + n) % n;
  let h = (Math.imul(a + 1, 374761393) + Math.imul(b + 1, 668265263) + Math.imul(sd, 69069)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/* Crystals: which of n x n grains a point is in. o = [two numbers of the grain, 0 to 1, and how far
   its middle is, in grains] */
function grains(n, sd) {
  return (u, v, o) => {
    const x = u * n,
      y = v * n,
      i0 = Math.floor(x),
      j0 = Math.floor(y);
    let best = 9,
      a = 0,
      b = 0;
    for (let j = j0 - 1; j <= j0 + 1; j++)
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        const d = (x - i - dice(i, j, n, sd)) ** 2 + (y - j - dice(i, j, n, sd + 1)) ** 2;
        if (d < best) {
          best = d;
          a = i;
          b = j;
        }
      }
    o[0] = dice(a, b, n, sd + 2);
    o[1] = dice(a, b, n, sd + 3);
    o[2] = Math.sqrt(best);
  };
}
/* Granite of two sizes of grains. kinds: [share, colour], the small ones only here and there */
function granite(kinds, specks, sd) {
  return (fast = (f) => f) => {
    const big = grains(120, sd),
      small = grains(270, sd + 10),
      A = fast(fbm(5, 3, sd)),
      B = fast(fbm(6, 2, sd + 5)),
      W = noise(150, sd + 7),
      g = [0, 0, 0],
      pick = (list, r) => {
        for (const [share, c] of list) if ((r -= share) < 0) return c;
        return list.at(-1)[1];
      };
    return (u, v, o) => {
      /* grains have crooked edges */
      const e = 0.0032 * W(u, v),
        cloud = A(u, v);
      big(u + e, v - e, g);
      const c = pick(kinds, Math.max(0, Math.min(0.999, g[0] + cloud * 0.3))),
        k = 1 + (g[1] - 0.5) * 0.07 - 0.05 * ss(0.4, 0.9, g[2]);
      for (let i = 0; i < 3; i++) o[i] = c[i] * k;
      small(u - e, v + e, g);
      if (g[0] < 0.13 + B(u, v) * 0.2) mix(o, pick(specks, g[1]), 0.8 * ss(0.85, 0.4, g[2]));
    };
  };
}

/* size: inches until it repeats; px: points of the picture for the 3D view; rough: from a mirror (0) to
   matt (1). make() gives at(u, v, o): the colour at that part of the picture, 0 to 255; with
   make(table) many points of it are fast. */
export const STONES = {
  softvein: {
    size: 100,
    px: 1400,
    rough: 0.13,
    make(fast = (f) => f) {
      const X = fast(fbm(3, 4, 61)),
        Y = fast(fbm(4, 4, 67)),
        Q = fast(fbm(4, 2, 79)),
        C = fast(fbm(3, 4, 83));
      return (u, v, o) => {
        const x = X(u, v),
          y = Y(u, v),
          q = Q(u, v),
          /* long thin veins, all more or less one way, that come and go */
          s = 2 * u + 3 * v + 0.42 * x,
          here = ss(-0.3, 0.3, q),
          main = vein(s, 0.012 + 0.01 * here) * (0.25 + 0.75 * here),
          shade = vein(s + 0.02, 0.09) ** 2 * here,
          side = vein(3 * u + 4 * v + 0.6 * y + 0.4, 0.018) * ss(-0.05, 0.35, -q),
          k = 0.66 * main + 0.24 * shade + 0.75 * side + 0.06 * ss(-0.1, 0.6, C(u, v));
        o[0] = 244 - 140 * k;
        o[1] = 243 - 135 * k;
        o[2] = 240 - 124 * k;
      };
    },
  },
  goldvein: {
    size: 110,
    px: 1400,
    rough: 0.1,
    make(fast = (f) => f) {
      const X = fast(fbm(3, 5, 101)),
        Y = fast(fbm(3, 5, 103)),
        Q = fast(fbm(3, 3, 113)),
        C = fast(fbm(3, 4, 127));
      return (u, v, o) => {
        const x = X(u, v),
          y = Y(u, v),
          q = Q(u, v),
          here = ss(-0.4, 0.2, q),
          s = 3 * v - 2 * u + 0.6 * x,
          /* a wide warm shade beside a darker line */
          wide = vein(s + 0.03 + 0.05 * q, 0.15 + 0.08 * q) ** 1.4 * here,
          core = vein(s, 0.018 + 0.018 * here) * (0.35 + 0.65 * here),
          fine = vein(3 * v + u + 0.5 * y + 0.3, 0.016) * ss(-0.1, 0.3, C(v, u));
        o[0] = 246;
        o[1] = 243;
        o[2] = 237;
        mix(o, [228, 222, 211], 0.5 * ss(0, 0.6, C(u, v)));
        mix(o, [212, 178, 122], 0.5 * wide * (0.75 + 0.6 * y));
        mix(o, [150, 108, 56], 0.78 * core);
        mix(o, [186, 150, 98], 0.6 * fine);
      };
    },
  },
  quartzite: {
    size: 96,
    px: 1400,
    rough: 0.16,
    make(fast = (f) => f) {
      const X = fast(fbm(2, 6, 131)),
        Y = fast(fbm(3, 6, 137)),
        F = fast(fbm(3, 6, 139)),
        Q = fast(fbm(3, 2, 151)),
        S = noise(170, 157);
      return (u, v, o) => {
        const x = X(u, v),
          y = Y(u, v),
          q = Q(u, v),
          /* the stone flows: soft bands that are much longer than wide */
          s = u + 2 * v + 0.45 * x,
          f = 0.55 * Math.sin(6.2832 * (2 * s + 0.35 * y)) * (0.6 + q) + 1.1 * F(u, v),
          line = vein(s + 0.2, 0.012) * ss(-0.2, 0.3, q),
          thin = vein(3 * v + 2 * u + 0.5 * y, 0.014) * ss(0, 0.35, -q);
        o[0] = 228;
        o[1] = 216;
        o[2] = 196;
        mix(o, [242, 236, 224], 0.9 * ss(0.05, 0.75, f));
        mix(o, [207, 184, 150], 0.8 * ss(0.1, 0.85, -f));
        mix(o, [158, 122, 82], 0.6 * line + 0.4 * thin);
        const k = 1 + 0.022 * S(u, v);
        for (let i = 0; i < 3; i++) o[i] *= k;
      };
    },
  },
  whitegranite: {
    size: 26,
    px: 1024,
    rough: 0.12,
    make: granite(
      [
        [0.46, [230, 228, 223]],
        [0.28, [213, 211, 206]],
        [0.17, [187, 185, 182]],
        [0.09, [152, 151, 151]],
      ],
      [
        [0.62, [62, 62, 65]],
        [0.38, [150, 137, 124]],
      ],
      163,
    ),
  },
  beigegranite: {
    size: 26,
    px: 1024,
    rough: 0.12,
    make: granite(
      [
        [0.4, [221, 201, 167]],
        [0.28, [204, 176, 134]],
        [0.18, [178, 141, 98]],
        [0.14, [234, 222, 198]],
      ],
      [
        [0.55, [56, 43, 35]],
        [0.45, [124, 78, 48]],
      ],
      181,
    ),
  },
  lightgray: {
    size: 30,
    px: 1024,
    rough: 0.16,
    make(fast = (f) => f) {
      const g = grains(256, 191),
        C = fast(fbm(3, 3, 193)),
        q = [0, 0, 0];
      return (u, v, o) => {
        g(u, v, q);
        const k = 6 * C(u, v) + (q[0] - 0.5) * 11 + (q[1] > 0.955 ? 24 * ss(0.6, 0.3, q[2]) : 0);
        o[0] = 181 + k;
        o[1] = 183 + k;
        o[2] = 184 + k;
      };
    },
  },
  concrete: {
    size: 80,
    px: 1200,
    rough: 0.42,
    make(fast = (f) => f) {
      const C = fast(fbm(3, 6, 197)),
        D = fast(fbm(5, 6, 199)),
        W = fast(fbm(3, 3, 211)),
        /* small holes, in some places */
        g = grains(240, 223),
        q = [0, 0, 0];
      return (u, v, o) => {
        g(u, v, q);
        const w = W(u, v),
          k =
            26 * C(u + 0.12 * w, v) +
            13 * D(v, u + 0.1 * w) -
            (q[0] > 0.985 ? 26 * q[1] * ss(0.4, 0.15, q[2]) : 0);
        o[0] = 153 + k;
        o[1] = 151 + k;
        o[2] = 147 + k;
      };
    },
  },
  soapstone: {
    size: 100,
    px: 1300,
    rough: 0.48,
    make(fast = (f) => f) {
      const X = fast(fbm(3, 5, 227)),
        Y = fast(fbm(3, 5, 229)),
        Q = fast(fbm(3, 2, 239)),
        C = fast(fbm(4, 6, 241));
      return (u, v, o) => {
        const q = Q(u, v),
          line =
            vein(2 * u + v + 0.6 * X(u, v), 0.01) * ss(-0.1, 0.35, q) +
            0.6 * vein(3 * u - v + 0.5 * Y(u, v), 0.009) * ss(0, 0.35, -q),
          k = 13 * C(u, v);
        o[0] = 76 + k;
        o[1] = 84 + k;
        o[2] = 83 + k;
        mix(o, [176, 184, 180], 0.5 * line);
      };
    },
  },
  blackvein: {
    size: 105,
    px: 1400,
    rough: 0.08,
    make(fast = (f) => f) {
      const X = fast(fbm(3, 5, 251)),
        Y = fast(fbm(4, 4, 257)),
        Q = fast(fbm(4, 3, 271)),
        C = fast(fbm(4, 5, 277));
      return (u, v, o) => {
        const q = Q(u, v),
          s = 2 * u + 3 * v + 0.55 * X(u, v),
          here = ss(-0.35, 0.25, q),
          core = vein(s, 0.009 + 0.012 * here * here) ** 0.7 * (0.3 + 0.7 * here),
          fog = vein(s - 0.025, 0.11) ** 2 * here,
          fine = vein(4 * u - 2 * v + 0.7 * Y(u, v) + 0.35, 0.016) * ss(-0.15, 0.3, C(v, u)),
          k = 6 * C(u, v);
        o[0] = 25 + k;
        o[1] = 25 + k;
        o[2] = 27 + k;
        mix(o, [120, 118, 116], 0.2 * fog);
        mix(o, [238, 235, 229], Math.min(1, 0.92 * core + 0.5 * fine));
      };
    },
  },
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
