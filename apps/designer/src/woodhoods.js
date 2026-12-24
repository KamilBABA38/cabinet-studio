/* Wood range hoods: ten styles, their shapes and their finishes. Our own designs, not from a catalog,
   so they have no price until the user types one. Pure and unit-tested.

   An item with `hood` (a key of STYLES) is one of these; without it a hood is the steel one of always.
   `color` is the finish of the whole hood: a cabinet color, a stain, or nothing = as the kitchen.
   `band` is the finish of its trim (the part that TRIM names): nothing = as the hood.

   Shapes are parts in inches: x from the middle, y from the bottom, z from the wall. The elevations,
   the small pictures in the list, 3D and photos all draw the same parts:
     box     from corner a to corner b
     loft    rectangular rings on top of each other; soft: a curve instead of edges
     plate   an outline seen from the front, from z0 to z1
     side    an outline seen from the side (z, y), from x0 to x1
     insert  where the steel part with the fan and the lamps is
   m: 'body' or 'band'. dir: the way the grain runs, up or along. */

import { isColor as isPaint } from './paints.js';

/* name, word for the trim, and the finish that the trim starts with */
export const STYLES = {
  taper: ['Tapered chimney', 'Band'],
  curve: ['Curved chimney', 'Band'],
  box: ['Straight box', 'Band'],
  shiplap: ['Shiplap box', 'Trim'],
  panel: ['Shaker panel box', 'Trim'],
  arch: ['Arched valance', 'Valance'],
  mantel: ['Mantel with corbels', 'Mantel'],
  strap: ['Angled with straps', 'Straps', 'whiteoak'],
  xbrace: ['X-brace farmhouse', 'Frame'],
  slim: ['Slim with wood band', 'Band', 'whiteoak'],
};
export const WIDTHS = [30, 36, 42, 48];

/* Stains: color, and how strong the grain stands out */
export const STAINS = {
  whiteoak: ['Natural white oak', '#bd9c72', 0.75],
  lightoak: ['Light oak', '#d9c09a', 0.6],
  honey: ['Honey', '#ad8150', 0.75],
  walnut: ['Walnut', '#654a37', 0.9],
  espresso: ['Espresso', '#38251b', 0.9],
  gray: ['Gray wash', '#99928a', 0.7],
  whitewash: ['Whitewashed', '#e0d9cc', 0.4],
  black: ['Black stained', '#211f1d', 1],
};
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
export const isStain = (v) => own(STAINS, v);
export const isWoodHood = (i) => i?.type === 'hood' && own(STYLES, i.hood);
export const trimName = (i) => STYLES[i.hood][1];

/* What the body and the trim of hood i are finished with: a cabinet color, a stain or a paint of any color,
   such as #aabbcc. isColor(v): v is a cabinet color. */
export function finishOf(i, kitchen, isColor) {
  const known = (v) => (isStain(v) || isPaint(v) || isColor(v) ? v : null),
    body = known(i.color) ?? kitchen;
  return { body, band: known(i.band) ?? body };
}

/* ----- The list ----- */
const nearest = (w) => WIDTHS.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));
/* Code and name of a hood of this width, which can be any */
export const named = (hood, w) => {
  const n = Math.round(w * 100) / 100;
  return { code: `WH-${hood.toUpperCase()}${n}`, name: `Wood hood, ${lower(hood)} ${n}"` };
};
const lower = (k) => STYLES[k][0].replace(/^[A-Z](?!-)/, (c) => c.toLowerCase());
export const hoodItems = () =>
  Object.entries(STYLES).flatMap(([hood, [, , band]]) =>
    WIDTHS.map((w) => ({
      ...named(hood, w),
      type: 'hood',
      src: 'app',
      w,
      h: 30,
      d: 22,
      hood,
      ...(band && { band }),
    })),
  );
export const itemOf = (list, hood, w) => list.find((c) => c.hood === hood && c.w === nearest(w));

/* ----- Height ----- */
/* Wood above a cooktop: the least distance that is usually asked for, and where a range ends */
export const CLEAR = 30;
/* and the least height of a hood */
export const LEAST = 12;
const RANGE = 36;
const same = (a, b) => Math.abs(a - b) < 0.1;
/* A new one hangs right above that distance and goes up to the ceiling */
export function standing(ceiling) {
  const h = Math.max(24, ceiling - RANGE - CLEAR);
  return { z: Math.max(0, ceiling - h), h };
}
/* room: h = ceiling, top = the line at which the cabinets end */
export const reachOf = (i, room) =>
  same(i.z + i.h, room.h) ? 'ceil' : same(i.z + i.h, room.top || 84) ? 'cabs' : 'own';
/* Place and height when it goes up to there; it only moves down when it would become too low */
export function reachTo(i, to, room) {
  const top = to === 'ceil' ? room.h : Math.min(room.top || 84, room.h),
    h = Math.max(LEAST, top - i.z);
  return { z: Math.max(0, top - h), h };
}

/* ----- Shapes ----- */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  mix = (a, b, t) => a + (b - a) * t;
const box = (m, x0, x1, y0, y1, z0, z1, dir = m === 'band' ? 'along' : 'up') => ({
  k: 'box',
  m,
  a: [x0, y0, z0],
  b: [x1, y1, z1],
  dir,
});
/* a box against the wall, smaller by e on its three free sides */
const block = (m, w, d, e, y0, y1, dir) => box(m, e - w / 2, w / 2 - e, y0, y1, 0, d - e, dir);
/* a ring against the wall */
const ring = (y, w, d) => ({ y, x0: -w / 2, x1: w / 2, z0: 0, z1: d });
const insert = (y, w, d) => ({
  k: 'insert',
  y,
  x0: -w / 2 + w * 0.1,
  x1: w / 2 - w * 0.1,
  z0: d * 0.1,
  z1: d * 0.86,
});
/* the board around the bottom, between two lips */
function skirt(w, d, b) {
  const l = b * 0.18;
  return [
    block('band', w, d, 0, 0, l),
    block('band', w, d, 0.5, l, b - l),
    block('band', w, d, 0, b - l, b),
  ];
}
/* a small crown that leans out to the full size */
const crown = (w, d, e, y0, y1) => ({
  k: 'loft',
  m: 'band',
  rings: [ring(y0, w - 2 * e, d - e), ring(y1, w, d)],
  dir: 'along',
});

const SHAPES = {
  taper(w, h, d) {
    const b = clamp(h * 0.17, 1.5, 5);
    return [
      ...skirt(w, d, b),
      {
        k: 'loft',
        m: 'body',
        rings: [ring(b, w - 2, d - 1), ring(h, Math.max(w * 0.5, 10), Math.max(d * 0.55, 6))],
        dir: 'up',
      },
      insert(0, w, d),
    ];
  },
  curve(w, h, d) {
    const b = clamp(h * 0.17, 1.5, 5),
      /* a high one is straight above the curve */
      top = Math.min(h, b + 36),
      N = 18,
      rings = Array.from({ length: N + 1 }, (_, n) => {
        const t = (1 - n / N) ** 2.5;
        return ring(
          mix(b, top, n / N),
          mix(Math.max(w * 0.42, 9), w - 2, t),
          mix(Math.max(d * 0.5, 5), d - 1, t),
        );
      });
    if (h - top > 0.01) rings.push({ ...rings.at(-1), y: h });
    return [
      ...skirt(w, d, b),
      { k: 'loft', m: 'body', rings, soft: true, dir: 'up' },
      insert(0, w, d),
    ];
  },
  box(w, h, d) {
    const b = clamp(h * 0.12, 1.2, 3.5);
    return [
      block('band', w, d, 0, 0, b),
      /* a thin shadow line */
      block('body', w, d, 0.7, b, b + 0.3),
      block('body', w, d, 0.2, b + 0.3, h),
      insert(0, w, d),
    ];
  },
  shiplap(w, h, d) {
    const b = clamp(h * 0.14, 1.2, 4.5),
      t = clamp(h * 0.08, 0.8, 2.5),
      n = Math.max(2, Math.round((h - b - t) / 5.5)),
      p = (h - b - t) / n;
    return [
      block('band', w, d, 0, 0, b),
      block('body', w, d, 1, b, h - t),
      ...Array.from({ length: n }, (_, k) =>
        block('body', w, d, 0.5, b + k * p + 0.08, b + (k + 1) * p - 0.08, 'along'),
      ),
      block('band', w, d, 0, h - t, h),
      insert(0, w, d),
    ];
  },
  panel(w, h, d) {
    const b = clamp(h * 0.05, 0.6, 1.5),
      c = clamp(h * 0.1, 0.8, 3),
      s = Math.min(2.75, w * 0.09, h * 0.12),
      n = w >= 45 ? 3 : w >= 33 ? 2 : 1,
      out = 1.1,
      deep = 0.6,
      X = w / 2 - out,
      Z = d - out,
      y0 = b,
      y1 = h - c,
      gap = (2 * X - s) / n;
    const frame = [];
    for (let k = 0; k <= n; k++)
      frame.push(box('body', k * gap - X, k * gap - X + s, y0, y1, Z - deep, Z));
    for (let k = 0; k < n; k++)
      for (const [p, q] of [
        [y0, y0 + s],
        [y1 - s, y1],
      ])
        frame.push(box('body', k * gap - X + s, (k + 1) * gap - X, p, q, Z - deep, Z, 'along'));
    for (const [p, q] of [
      [-X, deep - X],
      [X - deep, X],
    ]) {
      const f = Z - deep;
      frame.push(box('body', p, q, y0, y1, 0, s), box('body', p, q, y0, y1, f - s, f));
      frame.push(box('body', p, q, y0, y0 + s, s, f - s, 'along'));
      frame.push(box('body', p, q, y1 - s, y1, s, f - s, 'along'));
    }
    return [
      block('band', w, d, 0, 0, b),
      block('body', w, d, out + deep, y0, y1),
      ...frame,
      crown(w, d, out, y1, h),
      insert(0, w, d),
    ];
  },
  arch(w, h, d) {
    const r = clamp(Math.min(h * 0.2, w * 0.16), 1, 5.5),
      ap = clamp(h * 0.45, r + 1.5, 14),
      e = 0.5,
      t = 0.75,
      X = w / 2 - e,
      leg = clamp(w * 0.08, 1, 3.5),
      a = X - leg,
      N = 20,
      curve = Array.from({ length: N + 1 }, (_, n) => {
        const u = (2 * n) / N - 1;
        return [u * a, r * (1 - u * u)];
      });
    return [
      {
        k: 'plate',
        m: 'band',
        pts: [[-X, 0], ...curve, [X, 0], [X, ap], [-X, ap]],
        z0: d - e - t,
        z1: d - e,
        dir: [1, 0],
      },
      box('band', -X, t - X, 0, ap, 0, d - e - t),
      box('band', X - t, X, 0, ap, 0, d - e - t),
      box('body', t - X, X - t, r + 0.2, ap, 0, d - e - t),
      block('band', w, d, 0, ap, ap + 0.9),
      block('body', w, d, 1.5, ap + 0.9, h),
      insert(r + 0.2, w - 2, d - 1.5),
    ];
  },
  mantel(w, h, d) {
    const c = clamp(h * 0.24, 2, 7),
      t = clamp(h * 0.1, 1, 3),
      top = clamp(h * 0.09, 0.8, 2.75),
      cw = clamp(w * 0.085, 1.2, 3.5),
      x = w / 2 - 1,
      z = d - 1.5,
      N = 14,
      /* thin at the bottom, then out under the shelf */
      pts = [
        [0, 0],
        ...Array.from({ length: N + 1 }, (_, n) => {
          const u = n / N;
          return [mix(d * 0.2, z, u * u * (1.6 - 0.6 * u)), c * 0.9 * u];
        }),
        [z, c],
        [0, c],
      ];
    return [
      ...[
        [-x, cw - x],
        [x - cw, x],
      ].map(([x0, x1]) => ({ k: 'side', m: 'band', pts, x0, x1, dir: [0, 1] })),
      block('band', w, d, 0.6, c, c + t * 0.3),
      block('band', w, d, 0, c + t * 0.3, c + t),
      block('body', w, d, 2.5, c + t, h - top),
      {
        k: 'loft',
        m: 'band',
        rings: [ring(h - top, w - 5, d - 2.5), ring(h, w - 2, d - 1)],
        dir: 'along',
      },
      insert(c, w - 2 * cw - 2, d),
    ];
  },
  strap(w, h, d) {
    const b = clamp(h * 0.15, 1.5, 4.5),
      s = clamp(w * 0.065, 1, 2.75),
      X = w / 2 - 0.75,
      z = (y) => mix(d - 1, d * 0.55, (y - b) / (h - b)),
      n = w >= 40 ? 4 : 3,
      gap = (2 * X - s) / (n - 1),
      hs = Math.min(s, h * 0.12);
    return [
      ...skirt(w, d, b),
      {
        k: 'loft',
        m: 'body',
        rings: [ring(b, 2 * X, z(b)), ring(h, 2 * X, z(h))],
        dir: 'up',
      },
      ...Array.from({ length: n }, (_, k) => ({
        k: 'loft',
        m: 'band',
        rings: [b, h - hs].map((y) => ({
          y,
          x0: k * gap - X,
          x1: k * gap - X + s,
          z0: z(y) - 0.2,
          z1: z(y) + 0.5,
        })),
        dir: 'up',
      })),
      {
        k: 'loft',
        m: 'band',
        rings: [h - hs, h].map((y) => ring(y, 2 * X + 1, z(y) + 0.6)),
        dir: 'along',
      },
      insert(0, w, d),
    ];
  },
  xbrace(w, h, d) {
    const b = clamp(Math.min(h * 0.12, w * 0.1), 1, 3.75),
      X = w / 2 - 0.4,
      Z = d - 0.4,
      t = 0.8,
      y0 = b,
      y1 = h - b,
      H = y1 - y0,
      bays = w >= 40 ? 2 : 1,
      W = (2 * X - (bays + 1) * b) / bays,
      in0 = Z - t,
      boards = Math.max(3, Math.round((2 * X) / 4)),
      p = (2 * (X - t)) / boards,
      L = Math.hypot(W, H),
      e = b * 0.4,
      ex = Math.min((e * L) / H, W * 0.45),
      ey = (ex * H) / W,
      parts = [
        block('band', w, d, 0, 0, b),
        block('band', w, d, 0, h - b, h),
        box('body', t + 0.5 - X, X - t - 0.5, y0, y1, 0, in0 - 0.5),
      ];
    for (let k = 0; k < boards; k++) {
      const x = k * p - (X - t);
      parts.push(box('body', x + 0.07, x + p - 0.07, y0, y1, in0 - 0.5, in0));
    }
    for (let k = 0; k <= bays; k++) {
      const x = k * (W + b) - X;
      parts.push(box('band', x, x + b, y0, y1, in0, Z, 'up'));
    }
    for (const [p, q] of [
      [-X, t - X],
      [X - t, X],
    ]) {
      const s = Math.min(b, d * 0.2);
      parts.push(
        box('band', p, q, y0, y1, 0, s, 'up'),
        box('band', p, q, y0, y1, in0 - s, in0, 'up'),
      );
      parts.push(box('body', p + (p < 0 ? 0.3 : 0), q - (p < 0 ? 0 : 0.3), y0, y1, s, in0 - s));
    }
    for (let k = 0; k < bays; k++) {
      const x = k * (W + b) - X + b,
        slope = [
          [0, 0],
          [ex, 0],
          [W, H - ey],
          [W, H],
          [W - ex, H],
          [0, ey],
        ];
      parts.push(
        {
          k: 'plate',
          m: 'band',
          pts: slope.map(([u, v]) => [x + W - u, y0 + v]).reverse(),
          z0: in0,
          z1: Z - 0.12,
          dir: [-W / L, H / L],
        },
        {
          k: 'plate',
          m: 'band',
          pts: slope.map(([u, v]) => [x + u, y0 + v]),
          z0: in0,
          z1: Z - 0.06,
          dir: [W / L, H / L],
        },
      );
    }
    return [...parts, insert(0, w, d)];
  },
  slim(w, h, d) {
    const b = clamp(h * 0.24, 2, 7.5),
      W = clamp(w * 0.42, 6, 20),
      D = clamp(d * 0.6, 5, 14);
    return [block('band', w, d, 0, 0, b), box('body', -W / 2, W / 2, b, h, 0, D), insert(0, w, d)];
  },
};
/* smaller than this there is no room for the parts */
export const partsOf = ({ hood, w, h, d }) =>
  SHAPES[hood](Math.max(12, w), Math.max(10, h), Math.max(8, d));

/* What a part takes up: [x0, x1, y0, y1, z0, z1] */
export function extent(p) {
  const of = (k, q = p.pts) => {
    const v = q.map((c) => c[k]);
    return [Math.min(...v), Math.max(...v)];
  };
  if (p.k === 'box') return [0, 1, 2].flatMap((k) => [p.a[k], p.b[k]]);
  if (p.k === 'plate') return [...of(0), ...of(1), p.z0, p.z1];
  if (p.k === 'side') return [p.x0, p.x1, ...of(1), ...of(0)];
  if (p.k === 'insert') return [p.x0, p.x1, p.y, p.y, p.z0, p.z1];
  return [
    Math.min(...p.rings.map((r) => r.x0)),
    Math.max(...p.rings.map((r) => r.x1)),
    p.rings[0].y,
    p.rings.at(-1).y,
    Math.min(...p.rings.map((r) => r.z0)),
    Math.max(...p.rings.map((r) => r.z1)),
  ];
}

/* How wide and deep the hood is between the heights y0 and y1 above its bottom, or null when nothing
   is there. A tapered one leaves room for the crown of the cabinets beside it. */
export function sizeAt(i, y0, y1) {
  let w = 0,
    d = 0;
  for (const p of partsOf(i)) {
    const e = extent(p);
    if (p.k === 'insert' || e[2] >= y1 || e[3] <= y0) continue;
    if (p.k !== 'loft') {
      w = Math.max(w, -e[0], e[1]);
      d = Math.max(d, e[5]);
      continue;
    }
    p.rings.forEach((r, n) => {
      const q = p.rings[n + 1];
      if (!q || r.y >= y1 || q.y <= y0) return;
      for (const y of [Math.max(y0, r.y), Math.min(y1, q.y)]) {
        const t = (y - r.y) / (q.y - r.y);
        w = Math.max(w, -mix(r.x0, q.x0, t), mix(r.x1, q.x1, t));
        d = Math.max(d, mix(r.z1, q.z1, t));
      }
    });
  }
  return w ? { w: 2 * w, d } : null;
}

/* The wall that is covered: under an arch or between corbels the tile goes on up to the fan */
export function coverOf(i) {
  const up = partsOf(i).find((p) => p.k === 'insert').y;
  return { z: i.z + up, h: i.h - up };
}

/* The front as outlines, the ones further back first: { m, pts } with y from the bottom */
export function frontOf(i) {
  return partsOf(i)
    .filter((p) => p.k !== 'insert')
    .map((p) => {
      const [x0, x1, y0, y1, , z] = extent(p),
        pts =
          p.k === 'plate'
            ? p.pts
            : p.k === 'loft'
              ? [
                  ...p.rings.map((r) => [r.x0, r.y]),
                  ...p.rings.toReversed().map((r) => [r.x1, r.y]),
                ]
              : [
                  [x0, y0],
                  [x0, y1],
                  [x1, y1],
                  [x1, y0],
                ];
      return { m: p.m, pts, z };
    })
    .sort((a, b) => a.z - b.z);
}
