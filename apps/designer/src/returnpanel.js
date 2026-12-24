/* The dishwasher return panel (DWR3): a panel as deep as the cabinets that stands next to a dishwasher,
   with a strip on its front. Sizes measured from LineCraft's specification guide. Pure and unit-tested. */
import { sameRot } from './geometry.js';

const STRIP = 0.75, // how thick the strip on the front is
  SIDE = 0.5, // how thick the panel is
  IN = 0.25; // the panel sits this far from the edge of the strip

const isReturn = (i) =>
  i.type === 'filler' && (i.code ? /^DWR/i.test(i.code) : /^[LR]$/.test(i.ret ?? ''));

/* Where the panel is, seen from the front: 'L' or 'R', or null when the item is not one. `ret` is what
   the user has chosen. Without it the panel is on the side that people see: away from the dishwasher.
   A customer's 3D link has no codes, so there `ret` alone says what it is. */
export function returnSide(i, items = []) {
  if (!isReturn(i)) return null;
  if (i.ret === 'L' || i.ret === 'R') return i.ret;
  const a = (i.rot * Math.PI) / 180,
    next = items.flatMap((q) => {
      if (q.type !== 'dish' || !sameRot(q.rot, i.rot)) return [];
      const [x, y] = [q.x - i.x, q.y - i.y],
        along = x * Math.cos(a) + y * Math.sin(a),
        out = y * Math.cos(a) - x * Math.sin(a),
        gap = Math.abs(along) - (q.w + i.w) / 2;
      return gap < 2 && Math.abs(out) < i.d / 2 ? [{ gap, along }] : [];
    });
  next.sort((p, q) => p.gap - q.gap);
  return next.length && next[0].along < 0 ? 'R' : 'L';
}

/* Its two boards from above, in inches from the middle of the item: [x0, y0, x1, y1], back to front.
   front: how far the strip stands behind the front of the item (the doors are in front of it) */
export function returnBoards(i, side, front = 0) {
  const w = i.w / 2,
    d = i.d / 2 - front,
    t = Math.min(SIDE, i.w / 2),
    x = w - t - Math.min(IN, (i.w - t) / 2),
    at = side === 'R' ? x : -x - t;
  return {
    strip: [-w, d - STRIP, w, d],
    side: [at, -i.d / 2, at + t, d - STRIP],
  };
}
