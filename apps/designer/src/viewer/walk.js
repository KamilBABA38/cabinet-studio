/* Walking in the kitchen: where a person can stand, and one step. Pure and unit-tested.
   Places are [x, y] in inches on the floor. `a` is the direction of looking, in radians: 0 looks
   along x, a quarter turn along y. */
import * as G from '../geometry.js';

/* How far a person stays from walls and cabinets */
export const BODY = 8;
const HEAD = 66;

/* Gives free(x, y). boxOf(item): its box on the floor; solid(item): it stands in the way;
   passage(item): a door or opening that a person can go through */
export function ground(P, { boxOf, solid, passage }) {
  const floors = [G.outline(P.room), ...G.wallFloors(P)],
    walls = G.faces(P).filter((f) => !f.open && f.h > 40),
    things = P.items.filter(solid).map(boxOf),
    ways = P.items.filter(passage);
  const through = (x, y) =>
    ways.some((w) => {
      const c = G.cosd(w.rot),
        s = G.sind(w.rot),
        [dx, dy] = [x - w.x, y - w.y];
      return Math.abs(dx * c + dy * s) < w.w / 2 - 4 && Math.abs(dy * c - dx * s) < 24;
    });
  const hits = (b, x, y) =>
    x > b.x0 - BODY && x < b.x1 + BODY && y > b.y0 - BODY && y < b.y1 + BODY;
  return (x, y) => {
    if (things.some((b) => hits(b, x, y))) return false;
    if (!floors.some((p) => G.inside(p, x, y))) return false;
    return through(x, y) || !walls.some((f) => G.segDist(f.a, f.b, x, y) < BODY);
  };
}
/* Not above the head and not flat on the floor */
export const inTheWay = (i) => i.z < HEAD && i.z + i.h > 6;

/* A step of `ahead` and `aside` inches; along a wall when the way is blocked */
export function step(free, [x, y], a, ahead, aside = 0) {
  const dx = Math.cos(a) * ahead - Math.sin(a) * aside,
    dy = Math.sin(a) * ahead + Math.cos(a) * aside;
  /* somebody who already stands in something may always walk out of it */
  if (!free(x, y) || free(x + dx, y + dy)) return [x + dx, y + dy];
  if (free(x + dx, y)) return [x + dx, y];
  if (free(x, y + dy)) return [x, y + dy];
  return [x, y];
}
/* The free place nearest to [x, y], or null when there is none within `far` inches */
export function near(free, [x, y], far = 48) {
  if (free(x, y)) return [x, y];
  for (let r = 4; r <= far; r += 4)
    for (let k = 0; k < 16; k++) {
      const q = [x + r * Math.cos((k * Math.PI) / 8), y + r * Math.sin((k * Math.PI) / 8)];
      if (free(...q)) return q;
    }
  return null;
}
