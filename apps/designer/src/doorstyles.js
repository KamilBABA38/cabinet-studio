/* Door styles: which one a cabinet has, what it costs in it, and which cabinets belong together.
   Pure functions: no DOM and no app state, so they can be tested on their own.

   P.style.color is the style of the kitchen. An item with a style of its own keeps it in `color`;
   without that field it follows the kitchen, as in every project saved before. */
import { overlap, sameRot, cosd, sind } from './geometry.js';
import { MOLDS, accessoryKind } from './moldings.js';

/* A price can be the same for every door style, or set per style (SW, SD, SG, SE) */
export const priceIn = (entry, style) => entry.prices?.[style] ?? entry.price ?? null;

/* The front a molding stands against, or null. edges: { a, b, rot, z, foot, top }, for the same kind
   of molding, where z is the height the molding is fixed at. */
export function frontBehind(m, edges) {
  const k = MOLDS[m.code],
    u = [cosd(m.rot), sind(m.rot)];
  let best = null,
    most = 0;
  for (const e of edges) {
    if (!k || !sameRot(e.rot, m.rot)) continue;
    const s = (p) => (p[0] - m.x) * u[0] + (p[1] - m.y) * u[1],
      off = (e.a[1] - m.y) * u[0] - (e.a[0] - m.x) * u[1],
      /* an upright piece may stand beside the front it belongs to */
      half = m.w / 2 + (k.up ? 1 : 0),
      shared = Math.min(half, s(e.b)) - Math.max(-half, s(e.a)),
      level = k.up
        ? m.z < e.top && m.z + m.h > e.foot
        : Math.abs((k.slot === 'rail' ? m.z + m.h : m.z) - e.z) < 6;
    if (level && Math.abs(off) < 6 && shared > most + 1e-6) {
      most = shared;
      best = e;
    }
  }
  return best;
}

/* Accessories nobody sees cost the same in every style, unless the catalog says otherwise */
export const accessoryStyle = (code, entry, style) =>
  ['tray', 'bin'].includes(accessoryKind(code)?.kind) &&
  !(entry?.prices && Object.keys(entry.prices).length)
    ? null
    : style;

/* Lines of a price list. One line in: { key, code, item, qty, n, over, note, auto, style }, with
   over = price typed by the user and style = null when it does not matter. Lines with the same key
   and style become one row.
   find(code): the catalog entry. pr: the project's price settings. asm: order it assembled. */
export function priceRows(lines, { find, pr, asm: assembled, kitchen }) {
  const f = (1 + pr.styleUp / 100) * pr.mult,
    s = f * (1 + pr.markup / 100),
    g = new Map();
  for (const { key, code, item: o, qty, n, over, note, auto, style } of lines) {
    const id = key + '\n' + (style ?? '');
    let r = g.get(id);
    if (!r) {
      const m = find(code),
        lp = m ? priceIn(m, style ?? kitchen) : null,
        z = m || o,
        asm = (assembled && m?.asm) || 0;
      r = {
        key,
        code,
        style: style ?? null,
        name: m?.name || o.name || '',
        tr: m?.tr || (m?.name && m.name !== o.name ? m.name : o.tr) || '',
        size: z.w && z.type !== 'accessory' ? [z.w, z.h, z.d] : null,
        qty: 0,
        nums: [],
        list: lp,
        unit: over ?? (lp == null ? null : lp * s + asm * (1 + pr.markup / 100)),
        cu: lp == null ? 0 : lp * f + asm,
        note,
        auto,
      };
      g.set(id, r);
    }
    r.qty += qty;
    if (n) r.nums.push(n);
  }
  const rows = [...g.values()];
  for (const r of rows) r.total = (r.unit || 0) * r.qty;
  return rows;
}
/* The styles in a price list, the kitchen's own first */
export const stylesIn = (rows, kitchen) => {
  const used = new Set(rows.map((r) => r.style).filter((s) => s));
  if (!used.size) return [kitchen];
  return [...used].sort((a, b) => (b === kitchen) - (a === kitchen));
};

/* ----- Rows and islands ----- */
/* Two items stand against each other: side by side or back to back, not corner to corner.
   quads: the outlines of an item, each four [x, y] points in order. */
const REACH = 0.35;
function grown([a, b, c, d], along) {
  const [p, q, r, s] = along ? [a, b, c, d] : [b, c, d, a],
    l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
    k = [((q[0] - p[0]) / l) * REACH, ((q[1] - p[1]) / l) * REACH];
  return [
    [p[0] - k[0], p[1] - k[1]],
    [q[0] + k[0], q[1] + k[1]],
    [r[0] + k[0], r[1] + k[1]],
    [s[0] - k[0], s[1] - k[1]],
  ];
}
const touch = (P, Q) =>
  P.some((p) => Q.some((q) => overlap(grown(p, 1), q, 0.05) || overlap(grown(p, 0), q, 0.05)));
/* Everything that stands in one piece with `start`: a row along the walls or an island. Wall cabinets
   and the cabinets on the floor are separate rows. */
export function connected(start, items, quadsOf) {
  const high = (i) => i.z >= 36,
    left = items
      .filter((i) => i.id !== start.id && high(i) === high(start))
      .map((i) => ({ i, q: quadsOf(i) })),
    out = [{ i: start, q: quadsOf(start) }];
  for (let n = 0; n < out.length; n++)
    for (let k = left.length - 1; k >= 0; k--)
      if (touch(out[n].q, left[k].q)) out.push(...left.splice(k, 1));
  return out.map((o) => o.i);
}
