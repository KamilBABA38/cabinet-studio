/* Moving walls: which ones go along, where they snap, and pulling a corner of a square room.
   Inches; same axes as geometry.js. Pure functions: no DOM and no app state. */
import {
  WALL,
  cornerAngle,
  cross,
  endsAt,
  faces,
  outline,
  pushSide,
  pushWall,
  segDist,
} from './geometry.js';

const a = (w) => ({ x: w.ax, y: w.ay }),
  b = (w) => ({ x: w.bx, y: w.by }),
  /* from the middle of a wall to its side, and a little more */
  REACH = 0.6;
const meets = (v, w) =>
  [a(v), b(v)].some((p) => segDist(a(w), b(w), p.x, p.y) < w.t / 2 + REACH) ||
  [a(w), b(w)].some((p) => segDist(a(v), b(v), p.x, p.y) < v.t / 2 + REACH) ||
  cross(a(v), b(v), a(w), b(w));

/**
 * Everything connected to a wall, at a corner or against a side.
 * @param key the id of a drawn wall, or 'room' for the outside walls
 * @returns {{ room: boolean, walls: Set<string> }}
 */
export function connected(P, key) {
  const sides = faces({ ...P, walls: [] })
      .filter((f) => !f.open)
      .map((f) => {
        const [x, y] = [(-f.n[0] * WALL) / 2, (-f.n[1] * WALL) / 2];
        return { ax: f.a.x + x, ay: f.a.y + y, bx: f.b.x + x, by: f.b.y + y, t: WALL };
      }),
    byRoom = (w) => sides.some((s) => meets(w, s)),
    walls = new Set(),
    todo = [key];
  let room = false;
  while (todo.length) {
    const k = todo.pop();
    if (k === 'room') {
      if (room) continue;
      room = true;
      todo.push(...P.walls.filter(byRoom).map((w) => w.id));
      continue;
    }
    const w = P.walls.find((q) => q.id === k);
    if (!w || walls.has(k)) continue;
    walls.add(k);
    if (byRoom(w)) todo.push('room');
    todo.push(...P.walls.filter((q) => !walls.has(q.id) && meets(q, w)).map((q) => q.id));
  }
  return { room, walls };
}

/* The corners that line up with others: of what moves (mine) and of what stays */
export function snapPoints(P, group) {
  const mine = [],
    rest = [];
  for (const f of faces(P)) {
    if (f.open) continue;
    const list = (f.wall ? group.walls.has(f.wall) : group.room) ? mine : rest;
    for (const p of [f.a, f.b]) list.push([p.x, p.y], [p.x - f.n[0] * f.t, p.y - f.n[1] * f.t]);
  }
  return { mine, rest };
}
/* A move by (dx, dy) in whole inches, or a little different when walls then line up */
export function snapMove({ mine, rest }, dx, dy, tol) {
  return [dx, dy].map((v, k) => {
    let best = null;
    for (const p of mine)
      for (const q of rest) {
        const to = q[k] - p[k];
        if (Math.abs(to - v) < tol && (best === null || Math.abs(to - v) < Math.abs(best - v)))
          best = to;
      }
    return best ?? Math.round(v);
  });
}

/* Moves side w of the drawn walls by (dx, dy), as far as that is sideways for it */
function push(walls, id, dx, dy) {
  const w = walls.find((q) => q.id === id),
    l = Math.hypot(w.bx - w.ax, w.by - w.ay);
  pushWall(walls, id, (dx * -(w.by - w.ay) + dy * (w.bx - w.ax)) / l);
}
/* Pulls the corner at end e of a drawn wall by (dx, dy). The two walls stay square and get their new
   length. False: this is not a square corner of two walls, and nothing changed. */
export function pullCorner(walls, id, e, dx, dy) {
  const w = walls.find((q) => q.id === id),
    j = endsAt(walls, { x: w[e + 'x'], y: w[e + 'y'] }, id);
  if (j.length !== 1) return false;
  const v = j[0].w,
    [p, q] = [
      [w.bx - w.ax, w.by - w.ay],
      [v.bx - v.ax, v.by - v.ay],
    ];
  if (Math.abs(p[0] * q[0] + p[1] * q[1]) > 0.01 * Math.hypot(...p) * Math.hypot(...q))
    return false;
  push(walls, id, dx, dy);
  push(walls, v.id, dx, dy);
  return true;
}
/* The same for corner k of the room, when all its corners are square. null: they are not. */
export function pullRoomCorner(R, k, dx, dy) {
  const p = outline(R),
    n = p.length;
  if (p.some((_, i) => Math.abs((cornerAngle(p, i) % 180) - 90) > 0.05)) return null;
  const by = (i) => {
      const s = p[i],
        t = p[(i + 1) % n],
        l = Math.hypot(t.x - s.x, t.y - s.y);
      return (dx * -(t.y - s.y) + dy * (t.x - s.x)) / l;
    },
    z = (k + n - 1) % n;
  return pushSide(pushSide(p, k, by(k)), z, by(z));
}
