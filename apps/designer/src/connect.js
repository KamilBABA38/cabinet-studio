/* Countertops that the user connected: which of them are one piece, the stone that fills the gap between
   them, and the outline of the whole. Only the name of the group is saved (`join` on an item); everything
   here is worked out again after every change, so the piece follows its cabinets.
   Inches, seen from above. Pure functions: no DOM and no app state. */
import { overlap } from './geometry.js';

/* The widest gap that a countertop goes over */
export const REACH = 48;
/* Points this close together are one point */
const SAME = 2e-3;
/* Runs that are this close stand against each other */
const TOUCH = 0.3;
/* Two sides lie opposite each other when at least so much of them does */
const FACING = 12;

const dot = (p, q) => p[0] * q[0] + p[1] * q[1];
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const on = (p, u, s) => [p[0] + u[0] * s, p[1] + u[1] * s];
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const each = (p) => p.map((a, k) => [a, p[(k + 1) % p.length]]);

export function within(p, [x, y]) {
  let r = false;
  for (const [[a, b], [c, d]] of each(p))
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) r = !r;
  return r;
}
/* Below 0 for a hole */
const ringArea = (p) => each(p).reduce((s, [a, b]) => s + a[0] * b[1] - b[0] * a[1], 0) / 2;
/* Square inches inside the rings of an outline */
export const areaOf = (rings) => rings.reduce((s, p) => s + ringArea(p), 0);

/* The outline of every place where isIn(point) is true. polys: shapes whose sides are the only places
   where that can change. Returns rings of points; holes go around the other way. */
export function outline(polys, isIn) {
  const pts = [],
    idOf = (p) => {
      const k = pts.findIndex((q) => Math.abs(q[0] - p[0]) < SAME && Math.abs(q[1] - p[1]) < SAME);
      return k < 0 ? pts.push(p) - 1 : k;
    },
    sides = polys.flatMap(each),
    next = new Map();
  for (const [a, b] of sides) {
    const l = dist(a, b);
    if (l < SAME) continue;
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
      n = [-u[1], u[0]],
      cuts = [0, l];
    for (const [c, d] of sides) {
      const oc = dot(sub(c, a), n),
        od = dot(sub(d, a), n);
      if (Math.abs(oc) < SAME) cuts.push(dot(sub(c, a), u));
      if (Math.abs(od) < SAME) cuts.push(dot(sub(d, a), u));
      if (oc * od < 0 && Math.abs(oc) >= SAME && Math.abs(od) >= SAME)
        cuts.push(dot(sub(on(c, sub(d, c), oc / (oc - od)), a), u));
    }
    const ids = [
      ...new Set(
        cuts
          .filter((s) => s > -SAME && s < l + SAME)
          .sort((p, q) => p - q)
          .map((s) => idOf(on(a, u, s))),
      ),
    ];
    for (let k = 1; k < ids.length; k++) {
      const p = pts[ids[k - 1]],
        q = pts[ids[k]],
        m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
        left = isIn(on(m, n, 2 * SAME));
      if (left === isIn(on(m, n, -2 * SAME))) continue;
      const [from, to] = left ? [ids[k - 1], ids[k]] : [ids[k], ids[k - 1]];
      if (!next.has(from)) next.set(from, new Set());
      next.get(from).add(to);
    }
  }
  const rings = [];
  for (const start of next.keys())
    while (next.get(start).size) {
      const ring = [];
      let at = start,
        dir = null;
      do {
        ring.push(at);
        const out = [...(next.get(at) ?? [])];
        if (!out.length) break;
        /* where two shapes only meet in a point, stay with the same one */
        const turn = (k) => {
            const v = sub(pts[k], pts[at]);
            return Math.atan2(dir[0] * v[1] - dir[1] * v[0], dot(dir, v));
          },
          to = dir ? out.reduce((p, q) => (turn(q) > turn(p) ? q : p)) : out[0];
        next.get(at).delete(to);
        dir = sub(pts[to], pts[at]);
        at = to;
      } while (at !== start);
      const p = straight(ring.map((k) => pts[k]));
      if (p.length > 2 && Math.abs(ringArea(p)) > 0.01) rings.push(p);
    }
  return rings.sort((p, q) => ringArea(q) - ringArea(p));
}
/* Without the points in the middle of a straight side */
function straight(ring) {
  const p = [...ring];
  for (let k = 0; k < p.length && p.length > 2;) {
    const a = p[(k + p.length - 1) % p.length],
      b = p[(k + 1) % p.length],
      l = dist(a, b),
      v = sub(b, a),
      w = sub(p[k], a);
    if (l < SAME || Math.abs(v[0] * w[1] - v[1] * w[0]) / l < SAME) {
      p.splice(k, 1);
      k = Math.max(0, k - 1);
    } else k++;
  }
  return p;
}
const inAny = (polys) => {
  const B = polys.map((p) => {
    const X = p.map((q) => q[0]),
      Y = p.map((q) => q[1]);
    return { p, x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) };
  });
  return (q) =>
    B.some((b) => q[0] > b.x0 && q[0] < b.x1 && q[1] > b.y0 && q[1] < b.y1 && within(b.p, q));
};
/* All these shapes as one */
export const union = (polys) => outline(polys, inAny(polys));
/* What the first shapes cover and the others do not */
export function minus(polys, others) {
  const a = inAny(polys),
    b = inAny(others);
  return outline([...polys, ...others], (q) => a(q) && !b(q));
}
function crossing(p, q) {
  const a = inAny(p),
    b = inAny(q);
  return areaOf(outline([...p, ...q], (v) => a(v) && b(v)));
}

/* The part of a convex shape where dot(point, n) is at most c */
function clip(p, n, c) {
  return each(p).flatMap(([a, b]) => {
    const x = dot(a, n) - c,
      y = dot(b, n) - c;
    return [
      ...(x <= 0 ? [a] : []),
      ...((x < 0 && y > 0) || (x > 0 && y < 0) ? [on(a, sub(b, a), x / (x - y))] : []),
    ];
  });
}
/* The sides of a group of countertops: { a, b, n: the way it faces, end: 2 at the end of a run, 1 on a
   piece that may go either way, 0 in front or at the back } */
function sidesOf(c) {
  return union([...c.polys, ...c.fills])
    .flatMap(each)
    .map(([a, b]) => {
      const l = dist(a, b),
        u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
        n = [u[1], -u[0]],
        at = (p) => dot(sub(p, a), u),
        end = c.ends.reduce((best, e) => {
          const [s0, s1] = [at(e.a), at(e.b)].sort((x, y) => x - y),
            same =
              Math.abs(dot(sub(e.a, a), n)) < 0.05 &&
              Math.abs(dot(sub(e.b, a), n)) < 0.05 &&
              Math.min(l, s1) - Math.max(0, s0) > 1;
          return same ? Math.max(best, e.sure ? 2 : 1) : best;
        }, 0);
      return { a, b, u, n, l, end };
    });
}
/* Stone between two sides that look at each other */
function across(s, t) {
  if (dot(s.n, t.n) > -0.99999) return null;
  const at = (p) => dot(sub(p, s.a), s.u),
    [t0, t1] = [at(t.a), at(t.b)].sort((x, y) => x - y),
    lo = Math.max(0, t0),
    hi = Math.min(s.l, t1),
    gap = dot(sub(t.a, s.a), s.n);
  if (gap < -TOUCH || hi - lo < Math.min(FACING, Math.min(s.l, t.l) / 2) || hi - lo < 5)
    return null;
  const a = on(s.a, s.u, lo),
    b = on(s.a, s.u, hi);
  return {
    gap: Math.max(0, gap),
    fills: gap > SAME ? [[a, b, on(b, s.n, gap), on(a, s.n, gap)]] : [],
  };
}
/* Where two lines cross, each through a point in a direction */
function meet(p, u, q, v) {
  const d = u[0] * v[1] - u[1] * v[0],
    w = sub(q, p);
  return on(p, u, (w[0] * v[1] - w[1] * v[0]) / d);
}
/* Stone in the corner where two runs would meet when both go on straight ahead */
function around(s, t) {
  if (Math.abs(dot(s.n, t.n)) > 0.94) return null;
  /* one of the lines of s and one of t are the back of the corner, the others its front */
  const ahead = (side, p) => dot(sub(p, side.a), side.n);
  let P, Q;
  for (const [x, y] of [
    [t.a, t.b],
    [t.b, t.a],
  ]) {
    const p = meet(s.a, s.n, x, t.n),
      q = meet(s.b, s.n, y, t.n),
      ds = ahead(s, p) - ahead(s, q),
      dt = ahead(t, p) - ahead(t, q);
    if (ds * dt > 0) [P, Q] = ds > 0 ? [p, q] : [q, p];
  }
  if (!P || ahead(s, P) < -TOUCH || ahead(t, P) < -TOUCH) return null;
  const gap = Math.max(0, ahead(s, Q), ahead(t, Q)),
    /* each run goes on up to the line from the back to the front of the corner */
    l = dist(P, Q),
    n = [-(Q[1] - P[1]) / l, (Q[0] - P[0]) / l],
    fills = [s, t].flatMap((side) => {
      const far = Math.max(ahead(side, P), ahead(side, Q)) + 1,
        strip = [side.a, side.b, on(side.b, side.n, far), on(side.a, side.n, far)],
        m = dot(side.n, n) > 0 ? n : [-n[0], -n[1]],
        p = clip(strip, m, dot(P, m));
      return p.length > 2 && Math.abs(ringArea(p)) > 0.01 ? [p] : [];
    });
  return { gap, fills };
}
/* The best way to make one piece of the groups A and B: { cost, fills }, or { why } */
function bridge(A, B, blocked) {
  if (Math.abs(A.top - B.top) > 0.1) return { why: { k: 'height', a: A.top, b: B.top } };
  if (Math.abs(A.th - B.th) > 0.05) return { why: { k: 'thick', a: A.th, b: B.th } };
  const ways = [],
    a = A.sides,
    b = B.sides;
  for (const s of a)
    for (const t of b) {
      const q = across(s, t),
        r = s.end && t.end && around(s, t);
      if (q) ways.push({ ...q, cost: q.gap + 0.01 });
      /* a piece that may go either way goes on over its long side only when nothing else works */
      if (r) ways.push({ ...r, cost: r.gap + (s.end + t.end < 4 ? 1000 : 0) });
    }
  if (crossing(A.polys, B.polys) > 0.1) ways.push({ gap: 0, fills: [], cost: 0.005 });
  ways.sort((p, q) => p.cost - q.cost);
  let why = null;
  for (const w of ways) {
    const name = w.gap <= REACH && blocked(w.fills, A.top, A.th);
    if (w.gap <= REACH && !name) return w;
    why ??= name ? { k: 'between', name } : { k: 'far', gap: w.gap };
  }
  return { why: why || { k: 'line' } };
}

/* rows: the countertops that the user connected, each { ids, items: [{ poly, ends }], top, th }:
     poly   the outline of the countertop on one cabinet
     ends   the sides of it where the run ends: { a, b, sure }; sure is false on the long sides of a
            separate piece, which can lie either way
     top    height of the surface; th: thickness
   others: all other countertops, in the same form. What lies in the gap becomes a part of the piece.
   blocked(shapes, top, th): the name of what stands in the way there, or an empty string.
   Returns the pieces that this makes, normally one: { rows, polys, rings, fills, area }, and why it is
   more than one. polys: shapes that make up the whole, and may overlap; rings: its outline; fills: the
   stone that is not over one of the rows. */
export function connect(rows, others = [], blocked = () => '') {
  const renew = (c) => {
      c.sides = sidesOf(c);
      return c;
    },
    group = (r) => {
      const c = {
        rows: [r],
        polys: r.items.map((i) => i.poly),
        ends: r.items.flatMap((i) => i.ends),
        fills: [],
        top: r.top,
        th: r.th,
      };
      /* cabinets in a run may stand a hair apart */
      r.items.forEach((i, k) => {
        for (const j of r.items.slice(k + 1)) {
          const one = (q) => sidesOf({ polys: [q.poly], ends: [], fills: [] });
          for (const s of one(i))
            for (const t of one(j)) {
              const q = across(s, t);
              if (q && q.gap <= TOUCH) c.fills.push(...q.fills);
            }
        }
      });
      return renew(c);
    },
    merge = (A, B, fills) => {
      A.rows.push(...B.rows);
      A.polys.push(...B.polys);
      A.ends.push(...B.ends);
      A.fills.push(...B.fills, ...fills);
    },
    groups = rows.map(group),
    pool = [...others],
    known = new Map();
  let why = null;
  while (groups.length > 1) {
    let best = null;
    why = null;
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        const A = groups[i],
          B = groups[j],
          m = known.get(A) ?? known.set(A, new Map()).get(A),
          w = m.get(B) ?? m.set(B, bridge(A, B, blocked)).get(B);
        if (w.why) why ??= w.why;
        else if (!best || w.cost < best.w.cost) best = { A, B, w };
      }
    if (!best) break;
    const { A, B, w } = best;
    merge(A, B, w.fills);
    groups.splice(groups.indexOf(B), 1);
    if (w.fills.length)
      for (const r of [...pool])
        if (
          Math.abs(r.top - A.top) < 0.1 &&
          crossing(
            r.items.map((i) => i.poly),
            w.fills,
          ) > 1
        ) {
          pool.splice(pool.indexOf(r), 1);
          merge(A, group(r), []);
        }
    known.delete(A);
    for (const m of known.values()) m.delete(A);
    renew(A);
  }
  return {
    why: groups.length > 1 ? why : null,
    parts: groups.map((c) => {
      const polys = [...c.polys, ...c.fills],
        rings = union(polys);
      return {
        rows: c.rows,
        polys,
        rings,
        area: areaOf(rings),
        fills: c.fills.length ? minus(c.fills, c.polys).filter((p) => ringArea(p) > 0) : [],
      };
    }),
  };
}

/* The name of the first of these things that stands in one of the shapes. things: { name, quads } */
export const inTheWay = (shapes, things) =>
  things.find((t) => t.quads.some((q) => shapes.some((p) => overlap(p, q, 0.5))))?.name ?? '';

/* Why countertops cannot be one piece, in a sentence. fmt: how a size is written */
export function sentence(why, fmt) {
  if (!why) return '';
  if (why.k === 'height')
    return `They are not at the same height: one is ${fmt(why.a)} high and the other ${fmt(why.b)}.`;
  if (why.k === 'thick')
    return `They are not equally thick: one is ${fmt(why.a)} and the other ${fmt(why.b)}.`;
  if (why.k === 'between') return `${why.name} stands between them.`;
  if (why.k === 'far') return `They are too far apart: ${fmt(why.gap)}. The most is ${fmt(REACH)}.`;
  return 'They are not in line and do not meet in a corner.';
}
