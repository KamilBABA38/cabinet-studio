/* The user's own picture outside the windows.
   P.opts.outside is for all windows, item.out for one window: { pic: 'u:<id>', x, y, k }.
   k: size compared with the first fit; x, y: moved right and up, in parts of the picture.
   The picture itself is a material of the kind 'view' (materials.js). It stands DEPTH inches behind
   the wall, upright and never stretched, and goes on as its own mirror image beyond its edges. */

export const DEPTH = 60;
/* The first fit is for somebody who stands this far from the window */
const EYE = 120,
  ROOM = 1.3;
export const LIMIT = { x: [-1, 1], y: [-1, 1], k: [0.5, 4] };

const num = (v, [lo, hi], or) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or);
/* A choice from a file, or undefined when it is not one */
export function readOutside(o) {
  if (!o || typeof o.pic !== 'string' || !/^u:\w{1,40}$/.test(o.pic)) return undefined;
  return {
    pic: o.pic,
    x: num(o.x, LIMIT.x, 0),
    y: num(o.y, LIMIT.y, 0),
    k: num(o.k, LIMIT.k, 1),
  };
}
/* Cleans the choices of a project that comes from a file */
export function cleanOutside(p) {
  const tidy = (o, key) => {
    if (!o || !(key in o)) return o;
    const { [key]: old, ...rest } = o,
      v = readOutside(old);
    return v ? { ...rest, [key]: v } : rest;
  };
  return { ...p, opts: tidy(p.opts, 'outside'), items: p.items.map((i) => tidy(i, 'out')) };
}
export const outsideOf = (item, opts) => item.out ?? opts.outside;

/* The picture as a rectangle behind the wall that window `o` is in: { cx, cz, w, h } in inches.
   ops: the openings of this wall, { i: item, a, b: from and to along the wall, y0, y1: heights }.
   Windows that share the picture look at the same one, as at one garden. ratio: height / width. */
export function standing(o, ops, opts, ratio) {
  const set = outsideOf(o.i, opts),
    all = o.i.out ? [o] : ops.filter((q) => q.i.type === 'window' && !q.i.out),
    a = Math.min(...all.map((q) => q.a)),
    b = Math.max(...all.map((q) => q.b)),
    y0 = Math.min(...all.map((q) => q.y0)),
    y1 = Math.max(...all.map((q) => q.y1)),
    wide = (1 + DEPTH / EYE) * ROOM,
    w = Math.max((b - a) * wide, ((y1 - y0) * wide) / ratio) * set.k,
    h = w * ratio;
  return { cx: (a + b) / 2 + set.x * w, cz: (y0 + y1) / 2 + set.y * h, w, h };
}
/* The place in the picture (0 to 1, from the left and from below) that is seen through the point
   (s, z) of the opening. eye: { s, z, d } along the wall, height, distance from the wall. Without an
   eye: the place straight behind the point. */
export function seen(r, s, z, eye) {
  const f = eye ? DEPTH / Math.max(eye.d, 1) : 0,
    e = eye ?? { s, z };
  return [0.5 + (s + (s - e.s) * f - r.cx) / r.w, 0.5 + (z + (z - e.z) * f - r.cz) / r.h];
}
/* Where the picture lies in a preview of the window, in percent of the preview, seen from EYE */
export function preview(r, o) {
  const eye = { s: (o.a + o.b) / 2, z: (o.y0 + o.y1) / 2, d: EYE },
    [u0, v1] = seen(r, o.a, o.y1, eye),
    [u1, v0] = seen(r, o.b, o.y0, eye),
    w = 100 / (u1 - u0),
    h = 100 / (v1 - v0);
  return { left: -u0 * w, top: -(1 - v1) * h, w, h };
}
