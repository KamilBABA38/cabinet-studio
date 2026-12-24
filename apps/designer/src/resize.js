/* Panels, fillers and posts are cut to size, so their sides can be dragged. Inches; same axes as
   geometry.js: l(eft), r(ight), b(ehind) and f(ront) as you see the item from the front, t(op) and
   z (its bottom). Pure and unit-tested. */
import { cosd, sind, toWorld } from './geometry.js';

export const SIZE = { l: 'w', r: 'w', b: 'd', f: 'd', t: 'h', z: 'h' };
/* A size up to this is the thickness of a board, which nobody cuts */
const BOARD = 1.5;
const LEAST = 0.5,
  STEP = 0.25,
  /* smaller than a step: a side never sticks to a cabinet, but it can be exactly even with it */
  NEAR = 0.2;

/* The sides of item i that can be dragged. sold: its size in the catalog; keys: those of the drawing */
export const cutSides = (i, sold, keys) =>
  [...keys].filter((k) => (sold?.[SIZE[k]] || i[SIZE[k]]) > BOARD);

/* How far a side goes when the pointer moves by (dx, dy) on the drawing; above 0: the item grows */
export function outward(i, k, dx, dy, elev = false) {
  const c = cosd(i.rot),
    s = sind(i.rot),
    x = elev ? dx : dx * c + dy * s,
    y = dy * c - dx * s;
  return { l: -x, r: x, b: -y, f: y, t: -dy, z: dy }[k];
}

/* The place and size of item i after its side k went out by `by`. at: how far it is to what the side can
   be even with; most: how far it is to the wall, floor or ceiling there */
export function pulled(i, k, by, { at = [], most = Infinity } = {}) {
  const n = SIZE[k],
    near = at.toSorted((p, q) => Math.abs(p - by) - Math.abs(q - by))[0],
    step = Math.round((i[n] + by) / STEP) * STEP - i[n],
    go = Math.min(most, near !== undefined && Math.abs(near - by) <= NEAR ? near : step),
    size = Math.max(LEAST, i[n] + go),
    grew = size - i[n];
  if (k === 't') return { h: size };
  if (k === 'z') return { h: size, z: i.z - grew };
  const m = (grew / 2) * (k === 'l' || k === 'b' ? -1 : 1),
    [x, y] = n === 'w' ? toWorld(i, m, 0) : toWorld(i, 0, m);
  return { [n]: size, x, y };
}
