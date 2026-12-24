/* Several items selected at once: which of them move, how they move, which ones a box or a row takes in.
   Inches; same axes as geometry.js. Pure functions: no DOM and no app state, so they can be tested
   on their own. */
import { overlap, toWorld } from './geometry.js';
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
  const ids = new Map(items.map((i) => [i.id, newId()]));
  return items.flatMap((i) => {
    const n = { ...i, id: ids.get(i.id) };
    if (!i.on) return [n];
    n.on = i.on.flatMap((key) => {
      const k = key.lastIndexOf(':'),
        id = ids.get(key.slice(0, k));
      return id ? [id + key.slice(k)] : [];
    });
    return n.on.length ? [n] : [];
  });
}

/* ----- Cabinets that touch each other ----- */
const GAP = 0.3;
const level = (a, b) => a.z < b.z + b.h - 0.2 && b.z < a.z + a.h - 0.2;
/* Outlines of an item made wider by w and deeper by d on each side (below 0: smaller) */
const outlines = (i, rects, w = 0, d = 0) =>
  rects.map(([x0, y0, x1, y1]) => {
    const p = Math.max(w, (x0 - x1) / 4),
      q = Math.max(d, (y0 - y1) / 4);
    return [
      [x0 - p, y0 - q],
      [x1 + p, y0 - q],
      [x1 + p, y1 + q],
      [x0 - p, y1 + q],
    ].map((v) => toWorld(i, ...v));
  });
const meet = (P, Q) => P.some((p) => Q.some((q) => overlap(p, q, 0)));
/* Along a side, not only at a corner */
const sideBySide = (a, b, rectsOf) =>
  [
    [a, b],
    [b, a],
  ].some(([p, q]) => {
    const Q = outlines(q, rectsOf(q));
    return meet(outlines(p, rectsOf(p), GAP, -1), Q) || meet(outlines(p, rectsOf(p), -1, GAP), Q);
  });
/* The row or island that `start` belongs to: everything that touches it, or touches something that
   does, at the height of `start`. So a tall cabinet does not connect base cabinets to wall cabinets.
   Countertop pieces and countertop drawers standing on the row come along.
   items: without windows, doors and moldings. rectsOf(i): footprint in the item's own axes. */
export function touching(items, start, rectsOf) {
  const row = [start];
  for (const a of row)
    for (const b of items)
      if (
        b.type !== 'top' &&
        !row.includes(b) &&
        level(start, b) &&
        level(a, b) &&
        sideBySide(a, b, rectsOf)
      )
        row.push(b);
  const on = (t, i) =>
    Math.abs(t.z - i.z - i.h) < 2 && meet(outlines(t, rectsOf(t)), outlines(i, rectsOf(i)));
  return [
    ...row,
    ...items.filter(
      (t) =>
        (t.type === 'top' || t.type === 'ctd') && !row.includes(t) && row.some((i) => on(t, i)),
    ),
  ];
}
