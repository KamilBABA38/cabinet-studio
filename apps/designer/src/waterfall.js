/* Waterfall sides: stone that goes from the end of a countertop down to the floor, and the bar tops on
   low walls. Pure and unit-tested; everything in inches.
   A waterfall is { x, y, rot, w: thickness, d: width along the end of the countertop, z, h }.
   An end is one side of a countertop, seen from above: { a, b: its corners, n: the way it faces,
   rot: of a waterfall there, top: height of the surface, th: thickness }. */
import { edgeStrips } from './edges.js';
import { cosd, sind } from './geometry.js';

const mid = (e) => [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
const long = (e) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);

/* Where a waterfall meets the end of a countertop, or null. Both are cut at 45 degrees there: the
   countertop reaches over the waterfall. side: 1 or -1, on which side of the waterfall (in its own
   measures) the outside is; z0 to z1: the part of its width that the countertop covers. Ends in line that
   touch each other are covered together; first and last: the ends at z0 and at z1. */
export function joint(f, ends) {
  const ux = [cosd(f.rot), sind(f.rot)],
    uy = [-ux[1], ux[0]],
    seen = (p, u) => (p[0] - f.x) * u[0] + (p[1] - f.y) * u[1];
  const found = [];
  for (const e of ends) {
    const c = e.n[0] * ux[0] + e.n[1] * ux[1],
      side = Math.sign(c);
    if (Math.abs(c) < 0.999 || Math.abs(f.z + f.h - e.top) > 2.5) continue;
    if (Math.abs(seen(mid(e), ux) + (side * f.w) / 2) > 0.3) continue;
    const [p, q] = [seen(e.a, uy), seen(e.b, uy)].sort((a, b) => a - b),
      z0 = Math.max(p, -f.d / 2),
      z1 = Math.min(q, f.d / 2);
    if (z1 - z0 >= 1) found.push({ side, z0, z1, top: e.top, th: e.th, end: e });
  }
  if (!found.length) return null;
  const main = found.reduce((a, b) => (b.z1 - b.z0 > a.z1 - a.z0 ? b : a)),
    all = { ...main, first: main.end, last: main.end };
  for (let more = true; more;) {
    more = false;
    for (const q of found) {
      if (q.side !== all.side || Math.abs(q.top - all.top) > 0.02 || Math.abs(q.th - all.th) > 0.02)
        continue;
      if (q.z0 < all.z0 - 0.02 && q.z1 > all.z0 - 0.1) {
        Object.assign(all, { z0: q.z0, first: q.end });
        more = true;
      }
      if (q.z1 > all.z1 + 0.02 && q.z0 < all.z1 + 0.1) {
        Object.assign(all, { z1: q.z1, last: q.end });
        more = true;
      }
    }
  }
  return all;
}
/* The stone of a joined waterfall as four-sided pieces: the end of the countertop over it (part 'top')
   and the side itself ('leg'), a hair above them the glued joint ('seam'), with the shape of the countertop's edge all the way down to the floor.
   Both are cut at the same line, so the shape turns the corner there. w: thickness, h: height of the
   surface, th: thickness of the countertop, z0 and z1: from where to where; p0 and p1: the shapes at these
   ends, from edgeProfile or FLAT. Points are [outwards, up, along],
   p: four of them (0 1 / 2 3), n and m: which way the piece faces at 0 1 and at 2 3. */
export const FLAT = (th) => [
  [0, 0],
  [0, th],
];
export function legPieces({ w, h, th, z0, z1, p0, p1 }) {
  const out = [],
    W = w / 2,
    SLIM = 0.1,
    /* the way over the stone at depth t: along the top, over the hardly rounded corner, and down */
    path = (t) => {
      const x = W - (t * w) / th,
        c = SLIM * (1 - t / th);
      return [
        [-W, h - t],
        [x - c, h - t],
        [x - c / 2, h - t - c / 2],
        [x, h - t - c],
        [x, 0],
      ];
    },
    R = Math.SQRT1_2,
    way = [
      ['top', [0, 1]],
      ['top', [R, R]],
      ['leg', [R, R]],
      ['leg', [1, 0]],
    ],
    /* the joint on the path a: a thin line in the middle of its rounded corner, lifted along n */
    glue = (a, n) => {
      const l = Math.hypot(a[3][0] - a[1][0], a[3][1] - a[1][1]) / 2,
        f = l ? Math.min(1, 0.015 / l) : 0;
      return [a[1], a[3]].map((q) =>
        [0, 1].map((k) => a[2][k] + (q[k] - a[2][k]) * f + n[k] * 0.004),
      );
    };
  for (const [z, p, f] of [
    [z0, p0, -1],
    [z1, p1, 1],
  ])
    for (const { k, n, m } of edgeStrips(p)) {
      const [a, b] = [path(p[k][1]), path(p[k + 1][1])],
        at = (q, j) => [...q, z - f * p[j][0]];
      way.forEach(([part, u], s) => {
        const to = (v) => [u[0] * v[1], u[1] * v[1], f * v[0]];
        out.push({
          part,
          p: [at(a[s], k), at(a[s + 1], k), at(b[s], k + 1), at(b[s + 1], k + 1)],
          n: to(n),
          m: to(m),
        });
      });
      const v = [R * n[1], R * n[1], f * n[0]],
        lift = ([x, y], j) => [x, y, z - f * p[j][0] + v[2] * 0.004],
        [c, d] = [glue(a, v), glue(b, v)];
      out.push({
        part: 'seam',
        p: [lift(c[0], k), lift(c[1], k), lift(d[0], k + 1), lift(d[1], k + 1)],
        n: v,
        m: v,
      });
    }
  const a = path(p0[0][1]),
    [s0, s1] = [z0 + p0[0][0], z1 - p1[0][0]],
    [e0, e1] = [z0 + p0.at(-1)[0], z1 - p1.at(-1)[0]];
  way.forEach(([part, u], s) => {
    const n = [...u, 0];
    out.push({
      part,
      p: [
        [...a[s], s0],
        [...a[s + 1], s0],
        [...a[s], s1],
        [...a[s + 1], s1],
      ],
      n,
      m: n,
    });
  });
  const v = [R, R, 0],
    [c, d] = glue(a, v);
  out.push({
    part: 'seam',
    p: [
      [...c, s0],
      [...d, s0],
      [...c, s1],
      [...d, s1],
    ],
    n: v,
    m: v,
  });
  const n = [-1, 0, 0];
  out.push({
    part: 'leg',
    p: [
      [-W, h - th, e0],
      [-W, 0, e0],
      [-W, h - th, e1],
      [-W, 0, e1],
    ],
    n,
    m: n,
  });
  return out;
}
/* The place of a waterfall of thickness w at an end. d: its width, or nothing for the whole end;
   p: the pointer, for a waterfall that is narrower or wider than the end */
export function standAt(e, w, d = long(e), p = mid(e)) {
  const l = long(e),
    m = mid(e),
    u = [(e.b[0] - e.a[0]) / l, (e.b[1] - e.a[1]) / l],
    free = (l - d) / 2,
    s = (p[0] - m[0]) * u[0] + (p[1] - m[1]) * u[1],
    /* in line with a corner of the countertop, or in the middle */
    near = [free, -free, 0].find((v) => Math.abs(v - s) < 2.5) ?? s;
  return {
    x: m[0] + u[0] * near + (e.n[0] * w) / 2,
    y: m[1] + u[1] * near + (e.n[1] * w) / 2,
    rot: e.rot,
    d,
    z: 0,
    h: e.top,
  };
}
/* The end that is close to p, or null */
export function nearestEnd(p, ends, reach) {
  let best = null,
    least = reach;
  for (const e of ends) {
    const l = long(e),
      u = [(e.b[0] - e.a[0]) / l, (e.b[1] - e.a[1]) / l],
      s = Math.max(0, Math.min(l, (p[0] - e.a[0]) * u[0] + (p[1] - e.a[1]) * u[1])),
      far = Math.hypot(p[0] - e.a[0] - u[0] * s, p[1] - e.a[1] - u[1] * s);
    if (far < least) [best, least] = [e, far];
  }
  return best;
}
/* The bar top on a low wall as a countertop piece. w.cap: { a, b: how far it stands out on the two sides
   of the wall, e: past a free end, cmat }. face: the side `a` of the wall, with its direction u, its
   normal n and rot. past(end): how far it goes past the end 'a' or 'b' of the wall. */
export function barTop(w, face, past, th) {
  const { a, b, cmat } = w.cap,
    s = (e) => w[e + 'x'] * face.u[0] + w[e + 'y'] * face.u[1],
    [p, q] = s('a') < s('b') ? ['a', 'b'] : ['b', 'a'],
    s0 = s(p) - past(p),
    s1 = s(q) + past(q),
    o = w.ax * face.n[0] + w.ay * face.n[1] + (a - b) / 2,
    m = (s0 + s1) / 2;
  return {
    id: 'cap:' + w.id,
    src: 'top',
    type: 'top',
    x: face.u[0] * m + face.n[0] * o,
    y: face.u[1] * m + face.n[1] * o,
    rot: face.rot,
    w: s1 - s0,
    d: w.t + a + b,
    z: w.h,
    h: th,
    ...(cmat && { cmat }),
  };
}
