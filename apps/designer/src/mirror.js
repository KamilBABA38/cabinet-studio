/* The whole design seen in a mirror: left becomes right. Pure and unit-tested.
   The room keeps its place and size, so x becomes the width of the room minus x. */
import { clockwise } from './geometry.js';
import { textWidth } from './topsizes.js';

const round = (n) => Math.round(n * 1e6) / 1e6 + 0;
const turned = (deg) => (((round(deg) % 360) + 360) % 360) + 0;

/* Exchanges two fields, also when only one of them is there */
function swap(o, a, b) {
  const { [a]: x, [b]: y, ...rest } = o;
  if (y !== undefined) rest[a] = y;
  if (x !== undefined) rest[b] = x;
  return rest;
}

/* The ends of a molding */
const sides = (o) => swap(swap(o, 'tl', 'tr'), 'rl', 'rr');

/* Corner cabinets are the same in the mirror, only a quarter turn further: their corner is at the back
   left of the item. All others keep their back at the wall and change sides. */
function item(i, flip, isCorner, twoFronts) {
  const corner = isCorner(i),
    n = sides({ ...i, x: flip(i.x), rot: turned((corner ? 90 : 0) - i.rot) });
  /* a cabinet or a door without a side is hinged on the left */
  if (i.hinge || i.src === 'cab' || i.type === 'door') n.hinge = i.hinge === 'R' ? 'L' : 'R';
  if (i.ret) n.ret = i.ret === 'R' ? 'L' : 'R';
  if (i.ct && !corner) n.ct = swap(i.ct, 'l', 'r');
  if (i.cut) n.cut = sides(swap(i.cut, 'l', 'r'));
  /* an L-shaped corner cabinet has two fronts, which change places */
  const front = (k) => {
    const [id, at] = k.split(':');
    return twoFronts(id) ? id + ':' + (1 - at) : k;
  };
  if (i.on) n.on = i.on.map(front).reverse();
  /* the points where a molding was divided (moldparts.js) */
  if (i.from || i.to) {
    const point = (p) => (p?.k === undefined ? p : { k: front(p.k), f: 1 - p.f });
    n.from = point(i.to);
    n.to = point(i.from);
  }
  if (i.bare && twoFronts(i.id))
    n.bare = i.bare.map((k) => {
      const [slot, at] = k.split(':');
      return slot + ':' + (1 - at);
    });
  if (i.side) n.side = (i.side[0] === 'a' ? 'b' : 'a') + i.side.slice(1);
  if (corner && i.w !== i.d) [n.w, n.d] = [i.d, i.w];
  return n;
}

function note(n, flip) {
  if (n.k === 'dim') return { ...n, x: flip(n.x), x2: flip(n.x2), o: 0 - n.o };
  if (n.k === 'arrow') return { ...n, x: flip(n.x), x2: flip(n.x2) };
  /* a text begins at its left end */
  const w = Math.max(
    ...String(n.t ?? '')
      .split('\n')
      .map((q) => textWidth(q, n.fs || 5)),
  );
  return { ...n, x: round(flip(n.x) - w) };
}

function corners(pts, flip) {
  const p = clockwise(pts.map((q) => ({ ...q, x: flip(q.x) }))),
    /* wall 1 starts at the back left corner */
    k = p.reduce((m, q, j) => (q.x + q.y < p[m].x + p[m].y - 0.01 ? j : m), 0);
  return [...p.slice(k), ...p.slice(0, k)];
}

/**
 * @param {object} P the project
 * @param {(item: object) => boolean} isCorner
 * @param {(id: string) => boolean} twoFronts the item with this id is an L-shaped corner cabinet
 */
export function mirrored(P, isCorner, twoFronts = () => false) {
  const flip = (x) => round(P.room.w - x),
    n = {
      ...P,
      items: P.items.map((i) => item(i, flip, isCorner, twoFronts)),
      walls: P.walls.map((w) => ({ ...w, ax: flip(w.bx), ay: w.by, bx: flip(w.ax), by: w.ay })),
      notes: P.notes.map((q) => note(q, flip)),
    };
  if (P.room.pts) n.room = { ...P.room, pts: corners(P.room.pts, flip) };
  if (P.views)
    n.views = P.views.map((v) => ({
      ...v,
      pos: [flip(v.pos[0]), v.pos[1], v.pos[2]],
      target: [flip(v.target[0]), v.target[1], v.target[2]],
    }));
  return n;
}
