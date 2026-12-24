/* Several items selected at once: which of them move, how they move, which ones a box or a row takes in.
   Inches; same axes as geometry.js. Pure functions: no DOM and no app state, so they can be tested
   on their own. */
import { connected } from './doorstyles.js';
import { overlap } from './geometry.js';
import { isMold } from './moldings.js';

/* Shift+click: adds an item to the selection, or takes it out. The last one is the main item. */
export const toggled = (ids, id) => (ids.includes(id) ? ids.filter((q) => q !== id) : [...ids, id]);

/* Windows and doors stay in their wall. A molding with `on` follows its cabinets by itself. */
export const movers = (items, isOpening) =>
  items.filter((i) => !isOpening(i) && !(isMold(i) && i.on));

/* Where items are now, and the same items moved from there. Every item gets the same step from its
   own start, so the space between them stays the same however long a drag takes. */
export const starts = (items) => items.map((i) => ({ i, x: i.x, y: i.y }));
export function moveAll(from, dx, dy) {
  for (const { i, x, y } of from) {
    i.x = x + dx;
    i.y = y + dy;
  }
}
/* The space the items take on the plan: { w, d }. quads: their outlines */
export function sizeOf(quads) {
  const X = quads.flat().map((q) => q[0]),
    Y = quads.flat().map((q) => q[1]);
  return { w: Math.max(...X) - Math.min(...X), d: Math.max(...Y) - Math.min(...Y) };
}

/* A box drawn from point a to point b touches one of these outlines */
export function inBox(quads, a, b) {
  const box = [
    [Math.min(a[0], b[0]), Math.min(a[1], b[1])],
    [Math.max(a[0], b[0]), Math.min(a[1], b[1])],
    [Math.max(a[0], b[0]), Math.max(a[1], b[1])],
    [Math.min(a[0], b[0]), Math.max(a[1], b[1])],
  ];
  return quads.some((q) => overlap(q, box, 0));
}

/* Copies with new ids. A molding that follows cabinets follows their copies; when none of its
   cabinets is copied, it is not copied either. */
export function copies(items, newId) {
  const ids = new Map(items.map((i) => [i.id, newId()])),
    joins = new Map();
  return items.flatMap((i) => {
    const n = { ...i, id: ids.get(i.id) };
    /* copies of connected countertops are connected to each other, not to the originals */
    if (i.join) n.join = joins.get(i.join) ?? joins.set(i.join, newId()).get(i.join);
    if (!i.on) return [n];
    n.on = i.on.flatMap((key) => {
      const k = key.lastIndexOf(':'),
        id = ids.get(key.slice(0, k));
      return id ? [id + key.slice(k)] : [];
    });
    return n.on.length ? [n] : [];
  });
}

/* The row or island that `start` stands in, as for door styles, with the countertop pieces and
   countertop drawers that stand on it. items: without windows, doors and moldings. */
export function touching(items, start, quadsOf) {
  const loose = (i) => i.type === 'top' || i.type === 'ctd',
    row = connected(
      start,
      items.filter((i) => i.type !== 'top'),
      quadsOf,
    ),
    on = (t, i) =>
      Math.abs(t.z - i.z - i.h) < 2 &&
      quadsOf(t).some((p) => quadsOf(i).some((q) => overlap(p, q, 0)));
  return [
    ...row,
    ...items.filter((t) => loose(t) && !row.includes(t) && row.some((i) => on(t, i))),
  ];
}
