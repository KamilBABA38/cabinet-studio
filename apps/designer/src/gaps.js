/* How far an item is from the walls and from what stands next to it. Inches; same axes as geometry.js.
   Pure functions: no DOM and no app state.

   Sides are as you see the item from the front: l(eft), r(ight), b(ehind) and f (in front). */
import { along, cosd, hostOf, sind, span, toWorld } from './geometry.js';

/* Where each side points in the measures of the item */
const DIR = { l: [-1, 0], r: [1, 0], b: [0, -1], f: [0, 1] };
export const OTHER = { l: 'r', r: 'l', b: 'f', f: 'b' };
const turned = (rot, [x, y]) => [x * cosd(rot) - y * sind(rot), x * sind(rot) + y * cosd(rot)];

/* From point p in the direction dir to the first wall that is higher than z; null: there is none */
function reach(F, p, dir, z) {
  let best = null;
  for (const f of F) {
    const c = dir[0] * f.n[0] + dir[1] * f.n[1];
    if (f.open || f.h <= z || c > -0.1) continue;
    const t = ((f.a.x - p[0]) * f.n[0] + (f.a.y - p[1]) * f.n[1]) / c,
      s = along(f, p[0] + dir[0] * t, p[1] + dir[1] * t);
    if (t > 0 && s > -0.1 && s < f.len + 0.1 && (best === null || t < best)) best = t;
  }
  return best;
}

/**
 * Gaps to the walls. A window, door or opening is in a wall, so it only has the two ends of that wall.
 * @returns {{ l: ?number, r: ?number, b: ?number, f: ?number }} null: no wall on that side
 */
export function wallGaps(i, F, inWall = false) {
  if (inWall) {
    const f = hostOf(i, F),
      s = f && span(i, f);
    return { l: f ? s.s0 : null, r: f ? f.len - s.s1 : null, b: null, f: null };
  }
  const gap = (k) => {
    const across = k === 'l' || k === 'r',
      size = across ? i.w : i.d,
      side = (across ? i.d : i.w) / 2 - 0.1,
      dir = turned(i.rot, DIR[k]),
      /* the wall can be at an angle, or stand in front of only a part of this side */
      t = [-side, 0, side]
        .map((q) => reach(F, across ? toWorld(i, 0, q) : toWorld(i, q, 0), dir, i.z))
        .filter((q) => q !== null);
    return t.length ? Math.min(...t) - size / 2 : null;
  };
  return { l: gap('l'), r: gap('r'), b: gap('b'), f: gap('f') };
}

/**
 * The nearest of `others` on the left and on the right.
 * @returns {{ l: ?{ i: object, gap: number }, r: ?{ i: object, gap: number } }}
 */
export function nextTo(i, others) {
  const best = { l: null, r: null },
    c = cosd(i.rot),
    s = sind(i.rot);
  for (const o of others) {
    const q = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, b]) => {
        const [x, y] = toWorld(o, (a * o.w) / 2, (b * o.d) / 2);
        return [(x - i.x) * c + (y - i.y) * s, (y - i.y) * c - (x - i.x) * s];
      }),
      X = q.map((p) => p[0]),
      Y = q.map((p) => p[1]);
    if (Math.min(...Y) > i.d / 2 - 0.5 || Math.max(...Y) < 0.5 - i.d / 2) continue;
    for (const [k, gap] of [
      ['l', -i.w / 2 - Math.max(...X)],
      ['r', Math.min(...X) - i.w / 2],
    ])
      if (gap > -0.3 && (!best[k] || gap < best[k].gap)) best[k] = { i: o, gap };
  }
  return best;
}

/* Where the item goes when the gap on side k changes from `now` to `want` */
export function moved(i, k, now, want) {
  const [x, y] = turned(i.rot, DIR[OTHER[k]]);
  return { x: i.x + x * (want - now), y: i.y + y * (want - now) };
}
