/* The countertops that the app draws itself: what colour is where. Pure and unit-tested. The 3D view
   makes large pictures of them (stoneworker.js), core.js the small ones on the buttons.
   Everything repeats after `size` inches without a seam: noise() repeats after 1, so only whole
   numbers of u and v may go into it. */
import { fbm, noise } from './noise.js';

const ss = (a, b, x) => {
  x = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
const mix = (o, c, k) => {
  if (k <= 0) return;
  o[0] += (c[0] - o[0]) * k;
  o[1] += (c[1] - o[1]) * k;
  o[2] += (c[2] - o[2]) * k;
};
const times = (o, k) => {
  o[0] *= k;
  o[1] *= k;
  o[2] *= k;
};
/* A number from 0 to 1 for cell (i, j) of n x n */
const dice = (i, j, n, sd) => {
  const a = ((i % n) + n) % n,
    b = ((j % n) + n) % n;
  let h = (Math.imul(a + 1, 374761393) + Math.imul(b + 1, 668265263) + Math.imul(sd, 69069)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/* Numbers from 0 to 1 in a row */
const chances = (sd) => {
  let q = sd * 7919 + 13;
  return () => (q = (q * 16807) % 2147483647) / 2147483647;
};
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
/* Crystals or broken pieces: which of n x n cells a point is in. o = [two numbers of the cell, 0 to 1,
   how far its middle is, how far the next cell is (0 on the line between them)], in cells */
export function cells(n, sd) {
  /* the numbers of the cells; 32 at a time are worked out when they are needed */
  const N = n * n,
    done = new Uint8Array((N >> 5) + 1),
    X = new Float32Array(N),
    Y = new Float32Array(N),
    A = new Float32Array(N),
    B = new Float32Array(N),
    fill = (q) => {
      done[q] = 1;
      for (let k = q << 5; k < Math.min(N, (q + 1) << 5); k++) {
        const i = k % n,
          j = (k / n) | 0;
        X[k] = dice(i, j, n, sd);
        Y[k] = dice(i, j, n, sd + 1);
        A[k] = dice(i, j, n, sd + 2);
        B[k] = dice(i, j, n, sd + 3);
      }
    };
  return (u, v, o) => {
    const x = (u - Math.floor(u)) * n,
      y = (v - Math.floor(v)) * n,
      i0 = x | 0,
      j0 = y | 0;
    let best = 9,
      next = 9,
      c = 0;
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const row = (j < 0 ? n - 1 : j >= n ? j - n : j) * n,
        dy = y - j;
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        const k = row + (i < 0 ? n - 1 : i >= n ? i - n : i);
        if (!done[k >> 5]) fill(k >> 5);
        const a = x - i - X[k],
          b = dy - Y[k],
          d = a * a + b * b;
        if (d < best) {
          next = best;
          best = d;
          c = k;
        } else if (d < next) next = d;
      }
    }
    o[0] = A[c];
    o[1] = B[c];
    o[2] = Math.sqrt(best);
    o[3] = Math.sqrt(next) - o[2];
  };
}
/* Noise along a line, about -1 to 1, that repeats after 1. per: how many hills, oct: finer and finer */
export function line(per, oct, sd, n = 8192) {
  const t = new Float32Array(n + 1);
  for (let o = 0, a = 0.5; o < oct; o++, a /= 2) {
    const r = chances(sd + 31 * o),
      N = per << o,
      hill = Float32Array.from({ length: N }, () => 2 * r() - 1);
    for (let i = 0; i <= n; i++) {
      const x = ((i % n) / n) * N,
        k = x | 0,
        l = hill[k];
      t[i] += a * (l + (hill[(k + 1) % N] - l) * ss(0, 1, x - k));
    }
  }
  return (s) => {
    const x = (s - Math.floor(s)) * n,
      i = x | 0;
    return t[i] + (t[i + 1] - t[i]) * (x - i);
  };
}
/* Layers on top of each other, of very different thickness. inches: all of them together; kinds:
   [share, thinnest, thickest]. Gives at(s, o): o = [kind, a number of the layer 0 to 1, inches to its lower
   border, to its upper border, a number of each of the two borders] */
export function layers(inches, kinds, sd, n = 16384) {
  const r = chances(sd),
    list = [];
  let sum = 0,
    last = -1;
  while (sum < inches) {
    let q = r(),
      k = 0;
    while (k < kinds.length - 1 && (q -= kinds[k][0]) > 0) k++;
    if (k === last) k = (k + 1) % kinds.length;
    const [, a, b] = kinds[k],
      w = a * (b / a) ** r();
    list.push([k, r(), w, r()]);
    sum += w;
    last = k;
  }
  const at = new Uint16Array(n),
    from = [];
  let p = 0,
    i = 0;
  list.forEach((q, k) => {
    q[2] *= inches / sum;
    from.push(p);
    p += q[2];
    for (; i < n && ((i + 0.5) / n) * inches < p; i++) at[i] = k;
  });
  for (; i < n; i++) at[i] = list.length - 1;
  return (s, o) => {
    const x = s - Math.floor(s),
      k = at[(x * n) | 0],
      q = list[k];
    o[0] = q[0];
    o[1] = q[1];
    o[2] = Math.max(0, x * inches - from[k]);
    o[3] = Math.max(0, from[k] + q[2] - x * inches);
    o[4] = q[3];
    o[5] = list[(k + 1) % list.length][3];
  };
}

const WHITE = [249, 249, 247];

/* Quartzite: sand of an old sea that was pressed and folded. Many thin layers run along each other, each
   darker at one of its borders; some are wide and of another colour. Where the stone once broke, the
   layers are shifted a little and a fine white line remains.
   ground, light, dark: colours of the stone; bands: colours of the wide layers; seam: of the lines;
   share: how much of the stone the bands are. */
function quartzite({ ground, light, dark, bands, seam, share = 0.4, sd }) {
  return (fast = (f) => f) => {
    const L = 120 / Math.sqrt(5),
      A = fast(fbm(2, 3, sd), 256),
      B = fast(fbm(6, 4, sd + 1)),
      C = fast(fbm(3, 5, sd + 2)),
      /* these are read along the layers: long and narrow */
      G = fast(fbm(3, 4, sd + 3), 256),
      H = fast(fbm(8, 3, sd + 4)),
      F = fast(fbm(24, 4, sd + 5)),
      l2 = line(60, 4, sd + 7),
      l3 = line(330, 2, sd + 8),
      band = layers(
        L,
        [[1 - share, 1, 8], ...bands.map(() => [share / bands.length, 0.35, 3.4])],
        sd + 9,
      ),
      leaf = layers(
        L,
        [
          [0.5, 0.18, 1.5],
          [0.5, 0.25, 2.6],
        ],
        sd + 13,
      ),
      broken = cells(5, sd + 10),
      cracks = cells(13, sd + 11),
      p = new Float64Array(4),
      g = new Float64Array(4),
      q = new Float64Array(6),
      r = new Float64Array(6);
    return (u, v, o) => {
      const a = A(u, v),
        b = B(u, v),
        f = F(u, v),
        c = C(u, v),
        /* tiny grains: they repeat, but nobody can follow them */
        d = F(7 * u, 7 * v);
      broken(u + 0.02 * b + 0.05 * a, v + 0.02 * c + 0.002 * f, p);
      const s = 2 * v - u + 0.3 * a + 0.055 * b + 0.004 * f + 0.0006 * d + 0.016 * (p[0] - 0.5),
        t = 2 * u + v,
        come = G(t, 3 * s),
        g2 = H(t, 4 * s + 0.3),
        thin = l2(s + 0.006 * g2),
        hair = l3(s + 0.0015 * f);
      for (let i = 0; i < 3; i++) o[i] = ground[i];
      mix(o, light, 0.8 * ss(-0.1, 0.5, 0.5 * thin + 0.5 * c + 0.25 * hair));
      /* every layer has its own tone and is darker towards one side */
      leaf(s + 0.006 * g2 + 0.03 * come, r);
      const w0 = r[2] + r[3],
        near = Math.exp(-r[2] / (0.12 + 0.3 * w0)),
        lively = ss(-0.45, 0.3, g2 + 0.5 * c);
      mix(o, dark, lively * (0.34 * r[1] * r[1] + 0.6 * near * r[4]) + 0.16 * ss(0, 0.6, -hair));
      band(s + 0.016 * come, q);
      const e = Math.min(q[2], q[3]);
      if (q[0]) {
        const soft = Math.min(0.3, (q[2] + q[3]) * 0.2),
          here = ss(-0.36, 0.02, come + 0.5 * (q[1] - 0.5));
        mix(
          o,
          bands[q[0] - 1],
          ss(0, soft, e) * here * Math.min(1, 0.68 + 0.3 * thin + 0.3 * hair + 0.35 * near * r[4]),
        );
      }
      /* thin dark lines: at the borders of wide layers, and at some of the others */
      const n = q[2] < q[3] ? q[4] : q[5];
      mix(
        o,
        seam,
        0.55 * ss(0.12, 0.02, e + 0.04 * f) * ss(0.3, 0.9, n) * ss(-0.25, 0.3, g2 + 0.4 * come),
      );
      mix(
        o,
        seam,
        0.42 * ss(0.085, 0.015, r[2] + 0.03 * f) * ss(0.35, 1, r[4]) * ss(-0.2, 0.3, g2),
      );
      /* old breaks that healed white */
      const w1 = ss(0.013, 0.002, p[3]) * ss(-0.1, 0.35, b + 0.6 * f),
        m = ss(0, 0.45, c + 0.5 * b);
      let w2 = 0;
      if (m) {
        cracks(u + 0.012 * b + 0.0015 * f, v + 0.012 * c + 0.0015 * d, g);
        w2 = m * ss(0.024, 0.004, g[3]) * (0.4 + 0.6 * g[0]);
      }
      mix(o, WHITE, 0.45 * w1 + 0.42 * w2);
      times(o, 1 + 0.05 * d + 0.03 * f + 0.045 * F(29 * u, 31 * v));
    };
  };
}

/* Marble and what is made to look like it. The veins are cracks that were filled: they wander, split, get
   wide and thin, and have one sharp side and one that fades into the stone.
   ground, cloud: colours of the stone; vein, halo: of the veins and of the shade beside them; gap: inches from one
   vein to the next, from and to; wide: the widest vein in inches; fade: how far the shade goes, in
   inches; net: how strong the hair-thin lines between the veins are; wander: how crooked; clouds: how
   lively the stone itself is; grain: how rough it looks from close by */
function veined({
  ground,
  cloud,
  vein,
  halo,
  gap,
  wide,
  fade,
  net,
  wander = 1,
  clouds = 0.5,
  grain = 0.02,
  depth = 0.8,
  sd,
}) {
  return (fast = (f) => f) => {
    const L = 120 / Math.sqrt(5),
      A = fast(fbm(3, 3, sd), 256),
      B = fast(fbm(8, 5, sd + 1)),
      C = fast(fbm(3, 6, sd + 2)),
      G = fast(fbm(4, 4, sd + 3), 256),
      F = fast(fbm(24, 4, sd + 5)),
      main = layers(L, [[1, ...gap]], sd + 9),
      side = layers(L, [[1, gap[0] * 0.9, gap[1] * 1.3]], sd + 21),
      web = cells(9, sd + 10),
      q = new Float64Array(6),
      p = new Float64Array(4);
    return (u, v, o) => {
      const a = A(u, v),
        b = B(u, v),
        c = C(u, v),
        f = F(u, v),
        d = F(7 * u, 7 * v),
        s = 2 * v - u + wander * (0.24 * a + 0.075 * b) + 0.006 * f + 0.001 * d,
        t = 2 * u + v,
        come = G(t, 2 * s);
      for (let i = 0; i < 3; i++) o[i] = ground[i];
      mix(o, cloud, clouds * ss(-0.1, 0.65, 0.75 * c + 0.55 * G(t + 0.5, 4 * s) + 0.12 * d));
      let k = 0,
        h = 0;
      /* one set of veins runs with the stone, a weaker one across it */
      for (let n = 0; n < 2; n++) {
        const x = n ? s + 3 * u + 0.1 * c + 0.05 * b : s,
          z = n ? c : come;
        (n ? side : main)(x, q);
        for (let j = 0; j < 2; j++) {
          const r = q[4 + j],
            here = ss(-0.3 + 0.35 * n, 0.25 + 0.2 * n, z + 0.7 * (r - 0.5)) * (n ? 0.6 : 1);
          if (here <= 0) continue;
          const e = q[2 + j],
            /* the vein swells and shrinks on its way */
            w = wide * (0.12 + 0.88 * r * ss(-0.3, 0.5, b + 0.5 * f)) * (n ? 0.5 : 1);
          k = Math.max(k, here * ss(w, w * 0.25, e + 0.05 * f) * (0.55 + 0.45 * r));
          if (j ^ (r > 0.5)) h = Math.max(h, here * r * Math.exp((-e * 2.2) / (fade * (0.5 + r))));
        }
      }
      if (net) {
        const m = ss(-0.15, 0.4, 0.8 * come + 0.6 * b);
        if (m) {
          web(u + 0.05 * b + 0.05 * a + 0.004 * f, v + 0.05 * c + 0.004 * f, p);
          k = Math.max(k, net * m * ss(0.022, 0.003, p[3]) * (0.35 + 0.65 * p[1]));
        }
      }
      mix(o, halo, Math.min(1, h * (0.8 + 0.7 * f)));
      mix(o, vein, depth * k);
      times(o, 1 + grain * (d + 0.8 * F(29 * u, 31 * v)));
    };
  };
}

/* Granite: crystals of a few kinds, large and small ones, in clusters. kinds: [share, colour] of the large
   ones; specks: of the small ones between them; many: how many of these */
function granite({ kinds, specks, many = 0.2, big = 190, small = 360, soft = 0.35, sd }) {
  return (fast = (f) => f) => {
    const large = cells(big, sd),
      little = cells(small, sd + 10),
      A = fast(fbm(4, 5, sd + 1)),
      B = fast(fbm(6, 5, sd + 5)),
      W = fast(fbm(40, 3, sd + 7), 1024),
      g = new Float64Array(4),
      pick = (list, r) => {
        for (const [share, c] of list) if ((r -= share) < 0) return c;
        return list.at(-1)[1];
      };
    return (u, v, o) => {
      const e = W(u, v),
        e2 = W(v + 0.3, u),
        e3 = W(6 * u, 6 * v);
      large(u + 0.005 * e + 0.0022 * e3, v + 0.005 * e2 - 0.0018 * e3, g);
      /* crystals of one kind lie together, in patches of half an inch */
      const patch = W(2 * u + 0.4, 2 * v) + 0.7 * W(5 * u, 5 * v + 0.2) + 0.5 * A(u, v),
        c = pick(kinds, Math.max(0, Math.min(0.999, 0.4 * g[0] + 0.3 + 0.52 * patch))),
        k = 1 + (g[1] - 0.5) * 0.1 + 0.05 * e3 + 0.04 * e,
        /* crystals grow into each other */
        blur = soft * ss(0.18, 0, g[3]);
      for (let i = 0; i < 3; i++) o[i] = c[i] * k;
      mix(o, kinds[0][1], blur);
      little(u + 0.0035 * e2 + 0.0008 * e3, v + 0.0035 * e, g);
      const m = many * (1 + 1.3 * B(u, v));
      if (g[0] < m) {
        /* of every size, with a ragged edge */
        const r = 0.22 + 0.5 * ((g[0] * 97) % 1);
        mix(o, pick(specks, g[1]), 0.88 * ss(r, r * 0.6, g[2] + 0.3 * e3));
      }
    };
  };
}

/* Stone chips in resin. chips: [share, colour]; the rest is ground */
function chips({ ground, list, n = 640, clouds = 3, sd }) {
  return (fast = (f) => f) => {
    const g = cells(n, sd),
      C = fast(fbm(3, 5, sd + 1)),
      W = fast(noise(150, sd + 2), 1024),
      q = new Float64Array(4);
    return (u, v, o) => {
      const e = W(u, v);
      g(u + 0.0008 * e, v - 0.0008 * e, q);
      for (let i = 0; i < 3; i++) o[i] = ground[i] + clouds * C(u, v) + 3 * (q[1] - 0.5) + 2 * e;
      let r = q[0];
      for (const [share, c, k] of list)
        if ((r -= share) < 0) {
          mix(o, c, k * ss(0.62, 0.3, q[2]));
          break;
        }
    };
  };
}

function concrete({ ground, sd }) {
  return (fast = (f) => f) => {
    const A = fast(fbm(2, 5, sd)),
      B = fast(fbm(5, 6, sd + 1)),
      C = fast(fbm(3, 3, sd + 2)),
      F = fast(fbm(24, 4, sd + 3)),
      holes = cells(170, sd + 4),
      sand = cells(900, sd + 5),
      q = new Float64Array(4);
    return (u, v, o) => {
      const c = C(u, v),
        b = B(u + 0.1 * c, v),
        d = F(7 * u, 7 * v),
        /* the trowel went in arcs */
        arc = F(2 * u + v + 0.4 * c, 9 * v - 4 * u + 1.4 * c);
      let k = 21 * A(u + 0.08 * c, v) + 15 * b + 7 * arc * ss(-0.3, 0.4, c) + 5 * d;
      /* where the water stayed longer it is darker, with a soft edge */
      k -= 9 * ss(-0.12, 0.3, B(v, u + 0.15 * c));
      sand(u, v, q);
      k += 7 * (q[0] - 0.5);
      holes(u, v, q);
      if (q[0] > 0.93) k -= 60 * ss(0.05 + 0.16 * q[1], 0.02 + 0.1 * q[1], q[2] + 0.05 * d);
      o[0] = ground[0] + k;
      o[1] = ground[1] + k;
      o[2] = ground[2] + 0.96 * k;
    };
  };
}

/* A block of wooden strips glued side by side. size: inches of the picture; w: of a strip; tones: colours
   of the strips; pore: how dark the pores are */
function block({ size, w, tones, pore, ring, sd }) {
  return (fast = (f) => f) => {
    const [W, H] = size,
      rows = Math.round(H / w),
      r = chances(sd),
      /* the ends of the strips in every row: [from, tone, tone, place in the tree, slope, kind] */
      cut = Array.from({ length: rows }, () => {
        const a = [],
          first = r() * W;
        for (let x = first; x < first + W - 14; x += 17 + 40 * r())
          a.push([x % W, r(), r(), r() * 40, (r() - 0.5) * 0.02, r()]);
        return a.sort((p, q) => p[0] - q[0]);
      }),
      N = fast(fbm(12, 3, sd + 1)),
      P = fast(fbm(40, 3, sd + 2), 1024),
      R = fast(fbm(6, 3, sd + 3));
    return (u, v, o) => {
      const x = (u - Math.floor(u)) * W,
        y = (v - Math.floor(v)) * H,
        j = Math.min(rows - 1, (y / w) | 0),
        row = cut[j],
        yy = y - j * w;
      let k = row.length - 1,
        x0 = x + W;
      for (let i = 0; i < row.length; i++)
        if (row[i][0] <= x) {
          k = i;
          x0 = x;
        }
      const b = row[k],
        a = x0 - b[0],
        end = (k + 1 < row.length ? row[k + 1][0] : row[0][0] + W) - b[0],
        z = b[3],
        /* the grain leans a little and bends around the heart of the tree */
        g = yy + b[4] * a + 0.5 * R(a * 0.006 + z, yy * 0.05 + z),
        tree = R(a * 0.004 + z * 0.7, g * 0.11 + z),
        rings = Math.sin(6.2832 * ((2.2 + 3 * b[5]) * g + 3 * tree)),
        streak = N(a * 0.006 + z, g * 0.35 + z),
        fine = P(a * 0.012 + z, g * 0.8 + z),
        dash = ss(0.28, 0.75, P(a * 0.05 + z * 0.3, g * 1.9 + z)),
        n = tones.length - 1,
        c = tones[Math.min(n, (b[1] * (n + 1)) | 0)],
        joint = Math.max(
          0.55 * ss(0.032, 0.008, Math.min(yy, w - yy)),
          0.7 * ss(0.035, 0.01, Math.min(a, end - a)),
        ),
        t =
          (1 +
            0.13 * (b[2] - 0.5) +
            ring * (0.5 + 0.5 * b[5]) * (rings * 0.6 + 0.5 * tree) +
            0.12 * streak +
            0.09 * fine -
            pore * dash) *
          (1 - joint * 0.5);
      for (let i = 0; i < 3; i++) o[i] = c[i] * t;
      /* dark grain is warmer, light grain paler */
      o[2] *= 1 + 0.25 * (t - 1);
    };
  };
}

/* size: inches until it repeats, or [along, across]; rough: from a mirror (0) to matt (1). make() gives
   at(u, v, o): the colour at that part of the picture, 0 to 255. */
export const STONES = {
  quartz: {
    size: 60,
    rough: 0.16,
    make: chips({
      ground: [236, 235, 231],
      list: [
        [0.16, [250, 250, 248], 0.8],
        [0.13, [216, 214, 208], 0.7],
        [0.015, [168, 164, 156], 0.6],
      ],
      sd: 11,
    }),
  },
  marble: {
    size: 120,
    rough: 0.12,
    make: veined({
      ground: [238, 237, 233],
      cloud: [205, 206, 206],
      vein: [120, 122, 126],
      halo: [166, 168, 171],
      gap: [5, 26],
      wide: 0.55,
      fade: 2.6,
      net: 0.5,
      clouds: 0.62,
      sd: 503,
    }),
  },
  softvein: {
    size: 120,
    rough: 0.14,
    make: veined({
      ground: [240, 239, 235],
      cloud: [226, 226, 223],
      vein: [138, 139, 141],
      halo: [198, 198, 197],
      gap: [11, 34],
      wide: 0.32,
      fade: 1.8,
      net: 0.28,
      wander: 0.85,
      clouds: 0.5,
      grain: 0.012,
      sd: 661,
    }),
  },
  goldvein: {
    size: 120,
    rough: 0.12,
    make: veined({
      ground: [240, 237, 230],
      cloud: [226, 219, 206],
      vein: [150, 112, 66],
      halo: [205, 176, 130],
      gap: [9, 30],
      wide: 0.8,
      fade: 2.4,
      net: 0.55,
      clouds: 0.6,
      grain: 0.014,
      depth: 0.92,
      sd: 811,
    }),
  },
  sagequartzite: {
    size: 120,
    rough: 0.16,
    make: quartzite({
      ground: [214, 213, 208],
      light: [234, 233, 229],
      dark: [170, 169, 164],
      bands: [
        [163, 163, 161],
        [173, 171, 148],
        [188, 186, 167],
      ],
      seam: [102, 95, 82],
      share: 0.3,
      sd: 401,
    }),
  },
  quartzite: {
    size: 120,
    rough: 0.16,
    make: quartzite({
      ground: [223, 212, 194],
      light: [239, 231, 216],
      dark: [193, 175, 148],
      bands: [
        [203, 182, 150],
        [186, 172, 152],
        [212, 194, 164],
      ],
      seam: [128, 98, 68],
      share: 0.24,
      sd: 443,
    }),
  },
  whitegranite: {
    size: 60,
    rough: 0.13,
    make: granite({
      kinds: [
        [0.5, [228, 226, 220]],
        [0.24, [211, 209, 203]],
        [0.17, [180, 179, 176]],
        [0.09, [146, 146, 147]],
      ],
      specks: [
        [0.45, [58, 58, 62]],
        [0.43, [128, 124, 120]],
        [0.12, [126, 88, 80]],
      ],
      many: 0.11,
      sd: 163,
    }),
  },
  beigegranite: {
    size: 60,
    rough: 0.13,
    make: granite({
      kinds: [
        [0.44, [211, 195, 167]],
        [0.24, [193, 169, 133]],
        [0.18, [164, 153, 139]],
        [0.14, [226, 214, 190]],
      ],
      specks: [
        [0.42, [58, 48, 42]],
        [0.38, [134, 98, 66]],
        [0.2, [112, 66, 54]],
      ],
      many: 0.14,
      sd: 181,
    }),
  },
  butcher: {
    grain: true,
    size: [120, 60],
    rough: 0.42,
    make: block({
      size: [120, 60],
      w: 1.5,
      tones: [
        [189, 147, 101],
        [181, 138, 93],
        [198, 158, 113],
        [175, 131, 87],
        [193, 152, 108],
      ],
      pore: 0.12,
      ring: 0.05,
      sd: 311,
    }),
  },
  walnut: {
    grain: true,
    size: [120, 60],
    rough: 0.42,
    make: block({
      size: [120, 60],
      w: 1.5,
      tones: [
        [106, 77, 55],
        [97, 69, 49],
        [115, 84, 60],
        [89, 63, 46],
        [109, 78, 56],
        [123, 92, 67],
      ],
      pore: 0.26,
      ring: 0.09,
      sd: 331,
    }),
  },
  lightgray: {
    size: 60,
    rough: 0.18,
    make: chips({
      ground: [181, 183, 184],
      list: [
        [0.2, [204, 206, 206], 0.8],
        [0.2, [156, 158, 160], 0.75],
        [0.03, [232, 232, 230], 0.85],
        [0.02, [104, 106, 109], 0.8],
      ],
      n: 520,
      clouds: 5,
      sd: 191,
    }),
  },
  concrete: { size: 100, rough: 0.46, make: concrete({ ground: [152, 150, 146], sd: 197 }) },
  soapstone: {
    size: 120,
    rough: 0.5,
    make: veined({
      ground: [72, 79, 78],
      cloud: [92, 100, 98],
      vein: [176, 184, 180],
      halo: [104, 112, 109],
      gap: [9, 34],
      wide: 0.16,
      fade: 1.2,
      net: 0.34,
      wander: 1.15,
      clouds: 0.75,
      grain: 0.05,
      depth: 0.62,
      sd: 227,
    }),
  },
  granite: {
    size: 60,
    rough: 0.1,
    make: granite({
      kinds: [
        [0.5, [33, 34, 37]],
        [0.26, [46, 48, 52]],
        [0.16, [24, 25, 27]],
        [0.08, [54, 57, 61]],
      ],
      specks: [
        [0.6, [18, 18, 20]],
        [0.34, [62, 65, 70]],
        [0.06, [120, 125, 130]],
      ],
      many: 0.14,
      big: 230,
      small: 470,
      soft: 0.5,
      sd: 641,
    }),
  },
  blackvein: {
    size: 120,
    rough: 0.09,
    make: veined({
      ground: [26, 26, 28],
      cloud: [44, 44, 46],
      vein: [226, 222, 214],
      halo: [84, 82, 80],
      gap: [10, 36],
      wide: 0.34,
      fade: 0.9,
      net: 0.55,
      wander: 1.1,
      clouds: 0.4,
      depth: 0.95,
      sd: 251,
    }),
  },
};

/* Dots of a picture, as [red, green, blue, 255] from 0 to 255: rows y0 to y1 of stone id, when the whole
   picture is w x h. A stone that was drawn before is ready at once. */
const ready = new Map();
export function rows(id, w, h, y0, y1) {
  if (!ready.has(id)) {
    ready.clear();
    ready.set(id, STONES[id].make(table));
  }
  const at = ready.get(id),
    a = new Uint8ClampedArray(w * (y1 - y0) * 4),
    o = new Float64Array(3);
  for (let y = y0, k = 0; y < y1; y++)
    for (let x = 0; x < w; x++, k += 4) {
      at((x + 0.5) / w, (y + 0.5) / h, o);
      a[k] = o[0];
      a[k + 1] = o[1];
      a[k + 2] = o[2];
      a[k + 3] = 255;
    }
  return a;
}
/* Inches of the picture, along and across, and how many dots it is when one inch has `fine` of them */
export const inches = (id) => [STONES[id].size].flat().concat(STONES[id].size).slice(0, 2);
