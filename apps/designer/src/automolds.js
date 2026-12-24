/* The toe kicks and crowns that go on by themselves (P.opts.toe, P.opts.crown). They are worked out from
   the cabinets and never saved. The first change makes one a normal saved molding, and the fronts it ran
   along get no automatic one any more: they are named in `bare` on their cabinet, as 'toe:0' (the kind
   and the number of the front). Pure functions: no DOM and no app state, so they can be tested on their
   own. */
import { cosd, sameRot, sind } from './geometry.js';

/* The switches in P.opts, with the molding that each of them gives */
export const AUTO = { toe: 'TK8', crown: 'CM' };
/* Automatic pieces have a name that no saved item has */
export const autoId = (slot, keys) => `auto:${slot}:${keys[0]}`;
export const isAuto = (id) => String(id).startsWith('auto:');

/* The id of the cabinet and the number of the front in the key of a front */
export function frontOf(key) {
  const k = key.lastIndexOf(':');
  return [key.slice(0, k), +key.slice(k + 1)];
}
export const isBare = (i, slot, n) => !!i.bare?.includes(slot + ':' + n);
/* Takes the automatic piece off front n, or lets it come back. The list is replaced, never changed in
   place: a copied cabinet shares it. */
export function setBare(i, slot, n, on) {
  const mark = slot + ':' + n,
    a = (i.bare || []).filter((q) => q !== mark);
  if (on) a.push(mark);
  if (a.length) i.bare = a;
  else delete i.bare;
}

/* Breaks runs where kind(edge) changes. A front of the kind null goes with those next to it, and a piece
   of only fillers and panels is left out. part: this is not the whole row of cabinets. */
export function splitRuns(runs, kind) {
  return runs.flatMap((r) => {
    const parts = [];
    for (const e of r.edges) {
      const k = kind(e),
        last = parts.at(-1);
      if (last && (k === null || last.kind === null || last.kind === k)) {
        last.edges.push(e);
        last.kind ??= k;
      } else parts.push({ kind: k, edges: [e] });
    }
    if (parts.length < 2) return [{ ...r, kind: parts[0].kind }];
    return parts
      .map(({ kind, edges }, n) => {
        const a = edges[0],
          b = edges.at(-1);
        return {
          ...r,
          kind,
          edges,
          keys: edges.map((e) => e.key),
          a: a.a,
          b: b.b,
          len: Math.hypot(b.b[0] - a.a[0], b.b[1] - a.a[1]),
          dl: a.depth,
          dr: b.depth,
          part: true,
          /* the row goes on at a new end, so nothing turns there */
          ...(n > 0 && { tl: 0, jl: true }),
          ...(n < parts.length - 1 && { tr: 0, jr: true }),
        };
      })
      .filter((q) => q.edges.some((e) => !e.soft));
  });
}
/* The rows of one kind of molding. A piece that runs along only a part of its row (`part`) keeps its
   fronts to itself, so that no other one grows over it and it does not grow either. Two pieces that were
   one molding (moldparts.js) can share a front: they stay on one row. */
export function rowsOf(runs, molds) {
  const own = new Map();
  for (const m of molds) {
    if (!m.part || !m.on) continue;
    const shared = new Set(m.on.map((k) => own.get(k)).filter(Boolean));
    for (const [k, id] of own) if (shared.has(id)) own.set(k, m.id);
    for (const k of m.on) own.set(k, m.id);
  }
  return own.size ? splitRuns(runs, (e) => own.get(e.key) ?? (e.soft ? null : '')) : runs;
}
/* Where automatic pieces go. wants(edge): the front of a cabinet gets one; taken(edge): a molding of
   this kind is there already. */
export const autoRuns = (runs, wants, taken) =>
  splitRuns(runs, (e) => (taken(e) ? '' : e.soft ? null : wants(e) ? 'auto' : '')).filter(
    (r) => r.kind === 'auto',
  );
/* How many inches of front e are behind molding m, which stands along the same line */
export function overlapOn(m, e) {
  if (!sameRot(m.rot, e.rot)) return 0;
  const u = [cosd(m.rot), sind(m.rot)],
    at = ([x, y]) => (x - m.x) * u[0] + (y - m.y) * u[1],
    off = (e.a[1] - m.y) * u[0] - (e.a[0] - m.x) * u[1];
  if (Math.abs(off) > 6) return 0;
  return Math.max(0, Math.min(m.w / 2, at(e.b)) - Math.max(-m.w / 2, at(e.a)));
}
