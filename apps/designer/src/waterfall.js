/* Waterfall sides: stone that goes from the end of a countertop down to the floor, and the bar tops on
   low walls. Pure and unit-tested; everything in inches.
   A waterfall is { x, y, rot, w: thickness, d: width along the end of the countertop, z, h }.
   An end is one side of a countertop, seen from above: { a, b: its corners, n: the way it faces,
   rot: of a waterfall there, top: height of the surface, th: thickness }. */
import { cosd, sind } from './geometry.js';

const mid = (e) => [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
const long = (e) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);

/* Where a waterfall meets the end of a countertop, or null. Both are cut at 45 degrees there: the
   countertop reaches over the waterfall. side: 1 or -1, on which side of the waterfall (in its own
   measures) the outside is; z0 to z1: the part of its width that the countertop covers. */
export function joint(f, ends) {
  const ux = [cosd(f.rot), sind(f.rot)],
    uy = [-ux[1], ux[0]],
    seen = (p, u) => (p[0] - f.x) * u[0] + (p[1] - f.y) * u[1];
  let best = null;
  for (const e of ends) {
    const c = e.n[0] * ux[0] + e.n[1] * ux[1],
      side = Math.sign(c);
    if (Math.abs(c) < 0.999 || Math.abs(f.z + f.h - e.top) > 2.5) continue;
    if (Math.abs(seen(mid(e), ux) + (side * f.w) / 2) > 0.3) continue;
    const [p, q] = [seen(e.a, uy), seen(e.b, uy)].sort((a, b) => a - b),
      z0 = Math.max(p, -f.d / 2),
      z1 = Math.min(q, f.d / 2);
    if (z1 - z0 < 1 || (best && z1 - z0 <= best.z1 - best.z0)) continue;
    best = { side, z0, z1, top: e.top, th: e.th, end: e };
  }
  return best;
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
