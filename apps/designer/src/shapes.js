/* Walls placed as a ready shape: an L, a U or a closed box. Pure functions, in inches.
   A shape is the floor between its walls, { x, y, w, d }. Its sides are numbered clockwise from the
   back: 0 back, 1 right, 2 front, 3 left. `solid` says for each side whether it has a wall. */
import { WALL, off, outline, sameRot } from './geometry.js';

const SHAPES = { l: [0, 3], u: [0, 1, 3], box: [0, 1, 2, 3] };
export const isShape = (k) => k in SHAPES;
/* Smallest width or depth */
export const LEAST = 12;

/* Which sides have a wall after `turn` quarter turns clockwise */
export const solidSides = (k, turn = 0) =>
  [0, 1, 2, 3].map((j) => SHAPES[k].includes((((j - turn) % 4) + 4) % 4));

const cornersOf = (b) => outline({ w: b.w, d: b.d }).map((q) => ({ x: q.x + b.x, y: q.y + b.y }));
const OUT = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/* The shape as the room of the project: an outline like room.pts */
export const shapeRoom = (b, solid) =>
  cornersOf(b).map((q, j) => (solid[j] ? q : { ...q, open: true }));

/* ----- Snapping to the walls that are there (F: faces) ----- */
/* Places where side j fits: on the face of a wall that looks the same way, so that both share it, or
   behind an outside wall of the room, which has no face there and needs a wall of its own. */
function linesFor(j, solid, F) {
  const v = j % 2 ? 'x' : 'y',
    out = OUT[j][0] + OUT[j][1],
    L = [];
  for (const f of F) {
    if (f.open) continue;
    if (sameRot(f.rot, j * 90)) L.push(f.a[v]);
    else if (!f.wall && sameRot(f.rot, j * 90 + 180))
      L.push(f.a[v] - out * (f.t + (solid[j] ? WALL : 0)));
  }
  return L;
}
const closest = (L, v, tol) =>
  L.reduce((m, q) => (Math.abs(q - v) < (m == null ? tol : Math.abs(m - v)) ? q : m), null);

/* Shape b with its middle at (x, y) */
export function moveShape({ w, d }, x, y, { solid, F = [], tol = 4 }) {
  const put = (mid, size, lo, hi) => {
    const at = mid - size / 2,
      s = closest([...lo, ...hi.map((q) => q - size)], at, tol);
    return s ?? Math.round(at);
  };
  return {
    x: put(x, w, linesFor(3, solid, F), linesFor(1, solid, F)),
    y: put(y, d, linesFor(0, solid, F), linesFor(2, solid, F)),
    w,
    d,
  };
}
/* Shape from one corner to the opposite one, in whole inches unless it reaches a wall */
export function dragShape(p, q, { solid, F = [], tol = 4 }) {
  const fit = (u, v, lo, hi) => {
    const [a, b] = u < v ? [u, v] : [v, u],
      s = closest(lo, a, tol),
      e = closest(hi, b, tol);
    if (s != null && e != null && e > s) return [s, e - s];
    if (s == null && e != null) {
      const l = Math.max(0, Math.round(e - a));
      return [e - l, l];
    }
    const at = s ?? Math.round(a);
    return [at, Math.max(0, Math.round(b - at))];
  };
  const [x, w] = fit(p[0], q[0], linesFor(3, solid, F), linesFor(1, solid, F)),
    [y, d] = fit(p[1], q[1], linesFor(0, solid, F), linesFor(2, solid, F));
  return { x, y, w, d };
}

/* The walls that shape b needs, as lines { ax, ay, bx, by } through their middle, so that the space
   between them keeps its size. Where a wall already stands along a side, no second one is made. */
export function shapeWalls(b, solid, F = []) {
  const c = cornersOf(b),
    H = Math.max(0, ...F.map((f) => f.h)),
    /* parts [from, to] of every side that need a wall */
    parts = c.map((p, j) => {
      if (!solid[j]) return [];
      const len = j % 2 ? b.d : b.w,
        dir = OUT[(j + 1) % 4],
        s = (q) => (q.x - p.x) * dir[0] + (q.y - p.y) * dir[1];
      let free = [[0, len]];
      for (const f of F) {
        if (f.open || f.h < H || !sameRot(f.rot, j * 90) || Math.abs(off(f, p.x, p.y)) > 0.6)
          continue;
        const [s0, s1] = [s(f.a), s(f.b)];
        free = free.flatMap(([u, v]) =>
          s1 <= u || s0 >= v
            ? [[u, v]]
            : [
                [u, s0],
                [s1, v],
              ],
        );
        /* what is left at an end is shorter than a wall is thick */
        free = free.filter(([u, v]) => v - u > WALL);
      }
      return free;
    }),
    len = (j) => (j % 2 ? b.d : b.w),
    first = (j) => parts[j].some(([u]) => u === 0),
    last = (j) => parts[j].some(([, v]) => v === len(j)),
    t = WALL / 2;
  return c.flatMap((p, j) => {
    const dir = OUT[(j + 1) % 4],
      out = OUT[j],
      at = (s) => [p.x + dir[0] * s + out[0] * t, p.y + dir[1] * s + out[1] * t];
    return parts[j].map(([u, v]) => {
      /* two new walls meet in the middle of both; next to a wall that is there, the new one ends */
      const [ax, ay] = at(u === 0 && last((j + 3) % 4) ? -t : u),
        [bx, by] = at(v === len(j) && first((j + 1) % 4) ? v + t : v);
      return { ax, ay, bx, by };
    });
  });
}
/* Every corner of outline p lies in shape b */
export const covers = (b, p) =>
  p.every(
    (q) => q.x > b.x - 0.6 && q.x < b.x + b.w + 0.6 && q.y > b.y - 0.6 && q.y < b.y + b.d + 0.6,
  );
