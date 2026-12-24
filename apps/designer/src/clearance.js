/* Clearance warnings: fronts that cannot open, fronts that hit each other, and narrow walkways.
   Inches and degrees as in geometry.js. Pure functions: no DOM and no app state.

   Each front that opens needs a zone on the floor plan at its own height: a drawer its length in
   front of the cabinet, a door the quarter circle it swings through. */
import {
  along,
  at,
  cosd,
  degrees,
  faces,
  off,
  overlap as cross,
  sameRot,
  segDist,
  sind,
  toWorld,
  wallQuad,
} from './geometry.js';
import { CLEAR, isWoodHood } from './woodhoods.js';

/* Starting values. The user can change them. */
export const WALK = 36; /* least free floor in front of a front */
export const PULL = 2; /* how far handles stand out */

const FLOOR = 36 /* what begins below this height stands in the way of someone walking */,
  FACING = cosd(40) /* fronts turned less than this from each other face each other */,
  LEAST = 4; /* below this it is no walkway any more, just something in front */
const TRIM = new Set(['filler', 'panel', 'backpanel', 'decor', 'post']),
  NONE = new Set(['window', 'door', 'opening', 'top', 'molding', 'accessory']),
  /* made for a corner, so that the fronts next to them have room */
  ROOM = new Set(['filler', 'blind', 'wallblind']);

/* ----- Wood above a range ----- */
/* A wood hood that hangs too low above a range below it */
function lowHoods(items, quads) {
  const out = [];
  for (const a of items.filter(isWoodHood))
    for (const b of items) {
      const d = a.z - b.z - b.h;
      if (b.type !== 'range' || d < 0 || d > CLEAR - 0.05) continue;
      const Q = quads(a);
      if (!Q.some((q) => quads(b).some((r) => overlap(q, r, 1)))) continue;
      out.push({
        k: 'low',
        a: a.id,
        b: b.id,
        d,
        least: CLEAR,
        zones: Q,
        at: [a.x, a.y],
        g: 'low' + a.id,
      });
    }
  return out;
}

/* ----- Fronts that open ----- */
/* The fronts of an item that open: x from its left side and y from its bottom, as in fronts() of
   core.js. A door has a hinge; everything else comes straight out by `out`. */
export function openings(i, fronts = []) {
  const { w, h, d, type: t } = i;
  if (t === 'range') return [{ x: 0, y: 4, w, h: h - 9, out: 21 }];
  if (t === 'dish') return [{ x: 0, y: 4, w, h: h - 4, out: 27 }];
  if (t === 'fridge')
    return [
      { x: 0, y: 2, w, h: 24, out: Math.min(24, d - 3) },
      { x: 0, y: 26, w: w / 2, h: h - 26, hinge: 'L' },
      { x: w / 2, y: 26, w: w / 2, h: h - 26, hinge: 'R' },
    ];
  if (t === 'micro') return [{ x: 0, y: 0, w: w * 0.74, h, hinge: 'L' }];
  return fronts.flatMap(({ k, x, y, w, h, hinge }) =>
    k === 'door' || k === 'glass'
      ? [{ x, y, w, h, hinge }]
      : k === 'drawer' || k === 'pull'
        ? [{ x, y, w, h, out: Math.max(4, d - 3) }]
        : k === 'oven' || k === 'micro'
          ? [{ x, y, w, h, out: k === 'oven' ? 20 : 12 }]
          : [],
  );
}
/* The space a front needs to open, as a convex outline on the plan */
function zone(i, f) {
  const x0 = f.x - i.w / 2,
    x1 = x0 + f.w,
    y = i.d / 2;
  if (!f.hinge)
    return [
      [x0, y],
      [x1, y],
      [x1, y + f.out],
      [x0, y + f.out],
    ].map((q) => toWorld(i, ...q));
  const [x, s] = f.hinge === 'R' ? [x1, -1] : [x0, 1];
  return [
    [x, y],
    ...[0, 22.5, 45, 67.5, 90].map((a) => [x + s * f.w * cosd(a), y + f.w * sind(a)]),
  ].map((q) => toWorld(i, ...q));
}

/* ----- What stands in the room ----- */
/* Walls as outlines, without the parts where there is only an opening */
function wallParts(P) {
  const gaps = (P.items || []).filter((i) => i.type === 'opening' && i.z < 4),
    out = [];
  for (const f of faces(P)) {
    if (f.open || f.key.endsWith(':b')) continue;
    const cuts = gaps
        .filter((i) => {
          const o = off(f, i.x, i.y);
          return (sameRot(i.rot, f.rot) || sameRot(i.rot + 180, f.rot)) && o < 1 && o > -f.t - 1;
        })
        .map((i) => {
          const s = along(f, i.x, i.y);
          return [s - i.w / 2, s + i.w / 2];
        })
        .filter(([a, b]) => b > 0 && a < f.len)
        .sort((a, b) => a[0] - b[0]),
      wall = f.wall ?? f.key,
      add = (a, b) => {
        if (b - a > 0.5)
          out.push({
            wall,
            z0: 0,
            z1: f.h,
            quad: [at(f, a, 0), at(f, b, 0), at(f, b, -f.t), at(f, a, -f.t)],
          });
      };
    if (f.wall && !cuts.length) {
      const w = P.walls.find((q) => q.id === f.wall);
      out.push({ wall, z0: 0, z1: f.h, quad: wallQuad(w, P.walls) });
      continue;
    }
    let s = 0;
    for (const [a, b] of cuts) {
      add(s, a);
      s = Math.max(s, b);
    }
    add(s, f.len);
  }
  return out;
}
const levels = (a, b) => a.z0 < b.z1 - 0.2 && b.z0 < a.z1 - 0.2;
const centre = (q) => [
  q.reduce((s, p) => s + p[0], 0) / q.length,
  q.reduce((s, p) => s + p[1], 0) / q.length,
];
/* The same as overlap, after a quick look at the boxes around both */
function overlap(p, q, e) {
  for (const k of [0, 1]) {
    let a = Infinity,
      b = -Infinity,
      c = Infinity,
      d = -Infinity;
    for (const v of p) {
      if (v[k] < a) a = v[k];
      if (v[k] > b) b = v[k];
    }
    for (const v of q) {
      if (v[k] < c) c = v[k];
      if (v[k] > d) d = v[k];
    }
    if (b - c <= e || d - a <= e) return false;
  }
  return cross(p, q, e);
}
const hits = (p, Q, e = 0.3) => Q.some((q) => overlap(p, q, e));

/* ----- Distance in front ----- */
/* How far outline q stands in front of part a. Only sides of q that face the front count, so that
   a wall or cabinet beside it is not "in front". Returns the distance and the points between which
   it was measured, and how wide the part in front is, or nothing. */
function ahead(a, q) {
  const { i, x0, x1 } = a,
    c = cosd(i.rot),
    s = sind(i.rot),
    h = i.d / 2,
    L = q.map(([x, y]) => [(x - i.x) * c + (y - i.y) * s, (y - i.y) * c - (x - i.x) * s]);
  if (L.every((p) => p[1] < h) || L.every((p) => p[0] < x0 + 1) || L.every((p) => p[0] > x1 - 1))
    return null;
  const turn = L.reduce((t, p, k) => {
    const n = L[(k + 1) % L.length];
    return t + p[0] * n[1] - n[0] * p[1];
  }, 0);
  let best = null;
  let wide = 0;
  const see = (d, p, r) => {
    if (!best || d < best.d - 0.01) best = { d, wide, p: toWorld(i, ...p), q: toWorld(i, ...r) };
  };
  L.forEach((p, k) => {
    const n = L[(k + 1) % L.length],
      dx = n[0] - p[0],
      dy = n[1] - p[1],
      l = Math.hypot(dx, dy);
    if (l < 0.01 || (dx / l) * Math.sign(turn) < FACING) return;
    /* the part of this side that is right in front */
    const lo = Math.max(x0, Math.min(p[0], n[0])),
      hi = Math.min(x1, Math.max(p[0], n[0]));
    if (hi - lo < 1) return;
    wide = hi - lo;
    const y = (x) => p[1] + ((x - p[0]) * dy) / dx;
    if (Math.max(y(lo), y(hi)) < h) return;
    if (Math.abs(dy) / l < 0.01) {
      const m = (lo + hi) / 2;
      see(Math.max(0, y(m) - h), [m, h], [m, y(m)]);
      return;
    }
    for (const x of [lo, hi]) see(Math.max(0, y(x) - h), [x, h], [x, y(x)]);
    /* or from a corner of the front, square to the slanting side */
    for (const x of [x0, x1]) {
      const t = ((x - p[0]) * dx + (h - p[1]) * dy) / (l * l),
        r = [p[0] + t * dx, p[1] + t * dy];
      if (r[0] >= lo && r[0] <= hi && r[1] > h) see(Math.hypot(r[0] - x, r[1] - h), [x, h], r);
    }
  });
  return best;
}
/* Where the lines along two fronts meet */
function corner(i, j) {
  const a = toWorld(i, 0, i.d / 2),
    b = toWorld(j, 0, j.d / 2),
    u = [cosd(i.rot), sind(i.rot)],
    v = [cosd(j.rot), sind(j.rot)],
    s = u[0] * v[1] - u[1] * v[0],
    k = ((b[0] - a[0]) * v[1] - (b[1] - a[1]) * v[0]) / s;
  return [a[0] + u[0] * k, a[1] + u[1] * k];
}
const toQuad = (q, [x, y]) =>
  overlap(
    q,
    [
      [x - 0.1, y - 0.1],
      [x + 0.1, y - 0.1],
      [x + 0.1, y + 0.1],
      [x - 0.1, y + 0.1],
    ],
    0,
  )
    ? 0
    : Math.min(
        ...q.map((p, k) => {
          const n = q[(k + 1) % q.length];
          return segDist({ x: p[0], y: p[1] }, { x: n[0], y: n[1] }, x, y);
        }),
      );

/* ----- Search ----- */
/* All warnings, one for each pair. k: fronts(i) and quads(i) from core.js, corner(i) = made for a
   corner, and the limits walk and pull. Each has
     k: 'gap' = something in front, 'hit' = hits something closed, 'both' = when both are open,
        'low' = a wood hood less than `least` above a range
     a, b: the items (b is null for a wall), d, p, q: distance and where it was measured
     narrow / stuck: less than the limit / cannot open all the way
     island / flip: b / a belongs to a free-standing group, and the other one to a run at a wall
     zones: the spaces that cross, g: warnings with the same g are about the same place */
export function findWarnings(P, k) {
  const walk = k.walk ?? WALK,
    pull = k.pull ?? PULL,
    walls = wallParts(P),
    A = (P.items || [])
      .filter((i) => !NONE.has(i.type))
      .map((i) => {
        const fronts = openings(i, k.fronts(i));
        return {
          i,
          id: i.id,
          open: fronts.map((f) => ({
            z0: i.z + f.y,
            z1: i.z + f.y + f.h,
            zone: zone(i, f),
            /* handles are never right at the edge */
            grip: zone(i, {
              x: f.x + Math.min(2, f.w / 4),
              w: Math.max(f.w - 4, f.w / 2),
              out: pull,
            }),
          })),
          x0: Math.min(...fronts.map((f) => f.x)) - i.w / 2,
          x1: Math.max(...fronts.map((f) => f.x + f.w)) - i.w / 2,
          z0: i.z,
          z1: i.z + i.h,
          quads: k.quads(i),
          trim: TRIM.has(i.type),
          floor: i.z < FLOOR,
          r: Math.hypot(i.w, i.d) / 2,
          reach: Math.max(0, ...fronts.map((f) => f.out ?? f.w)),
        };
      }),
    close = (a, b, m) => Math.hypot(a.i.x - b.i.x, a.i.y - b.i.y) < a.r + b.r + m,
    out = [];
  /* cabinets that touch form a group: a run along the walls, or an island */
  const group = A.map((_, n) => n),
    root = (n) => (group[n] === n ? n : (group[n] = root(group[n])));
  A.forEach((a, n) => {
    a.n = n;
    for (let m = 0; m < n; m++) {
      const b = A[m];
      if (root(m) !== root(n) && close(a, b, 1) && a.quads.some((q) => hits(q, b.quads, -1)))
        group[root(n)] = root(m);
    }
  });
  const fixed = new Set();
  for (const a of A)
    if (!fixed.has(root(a.n)) && walls.some((w) => hits(w.quad, a.quads, -1.5)))
      fixed.add(root(a.n));
  const free = (a) => !fixed.has(root(a.n));

  /* the same place seen from the other side, or by a neighbour, is one warning */
  const gaps = [],
    gapOf = (a, b) => {
      const dir = a.i.rot;
      let [x, y, r] = [root(a.n), b.wall ?? root(b.n), dir];
      if (b.wall == null && x > y) [x, y, r] = [y, x, dir + 180];
      const same = (g) => {
          const t = degrees(cosd(g.r - r), sind(g.r - r)),
            turn = Math.min(t, 360 - t);
          return g.x === x && g.y === y && (turn < 46 || (x === y && turn > 134));
        },
        g = gaps.findIndex(same);
      return 'g' + (g < 0 ? gaps.push({ x, y, r }) - 1 : g);
    },
    corners = [],
    cornerOf = (c) => {
      const n = corners.findIndex((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < 4);
      return 'c' + (n < 0 ? corners.push(c) - 1 : n);
    };
  /* a deeper cabinet or appliance along the next wall, past the corner: nobody walks there */
  const sticksOut = (a, b, wide) =>
    wide < 12 && Math.abs(cosd(a.i.rot - b.i.rot)) < 0.7 && !free(a) && !free(b);
  const stuckAt = new Set();
  for (const a of A) {
    if (!a.open.length) continue;
    const far = Math.max(walk, a.reach),
      seen = [];
    for (const b of [...A, ...walls]) {
      if (b === a || (b.i && !close(a, b, far))) continue;
      const Q = b.quads ?? [b.quad];
      /* one on top of the other is marked red already */
      if (levels(a, b) && a.quads.some((q) => hits(q, Q, 0.2))) continue;
      if (b.trim && root(a.n) === root(b.n)) continue;
      const f = Q.map((q) => ahead(a, q))
        .filter(Boolean)
        .sort((p, q) => p.d - q.d)[0];
      if (f && f.d < far) seen.push({ b, Q, ...f });
      else if (!b.trim) seen.push({ b, Q, d: null });
    }
    const front = seen.filter((s) => s.d != null).sort((p, q) => p.d - q.d),
      stops = ({ b, Q }) => !b.trim && a.open.some((o) => levels(o, b) && hits(o.zone, Q)),
      stop = front.find(stops),
      near = front.find(
        ({ b, wide }) => a.floor && (b.wall != null || (b.floor && !sticksOut(a, b, wide))),
      );
    for (const s of new Set([stop, near])) {
      if (!s) continue;
      const stuck = s === stop,
        narrow = s === near && s.d < walk - 0.05 && s.d >= LEAST;
      if (!stuck && !narrow) continue;
      const { b, d, p, q } = s;
      if (stuck && b.id) stuckAt.add(a.id + b.id).add(b.id + a.id);
      out.push({
        k: 'gap',
        a: a.id,
        b: b.id ?? null,
        d,
        p,
        q,
        stuck,
        narrow,
        /* what the walkway is named after: "B24 and the island" */
        island: !!b.id && free(b) && !free(a),
        flip: !!b.id && free(a) && !free(b),
        walk,
        g: gapOf(a, b),
      });
    }
    /* what a front touches on its way, beside it */
    const limit = stop?.d ?? Infinity;
    for (const { b, Q, d } of seen) {
      if (d != null || (b.i && !close(a, b, a.reach + pull))) continue;
      for (const o of a.open) {
        const body = levels(o, b) && Q.find((q) => overlap(o.zone, q, 0.3)),
          grip = !body && b.open?.find((q) => levels(o, q) && overlap(o.zone, q.grip, 0.25));
        if (!body && !grip) continue;
        /* it stops before it gets there */
        if (body && limit < Infinity && farther(a, body, limit)) continue;
        out.push({
          k: 'hit',
          a: a.id,
          b: b.id ?? null,
          zones: [o.zone, ...(grip ? [grip.zone] : [])],
          at: centre(grip ? [centre(o.zone), centre(grip.zone)] : o.zone),
          far: b.i ? Math.hypot(b.i.x - a.i.x, b.i.y - a.i.y) : 0,
          /* next to each other, where a filler can go */
          fill: !!b.i && root(a.n) === root(b.n),
          g:
            b.i && Math.abs(sind(a.i.rot - b.i.rot)) > 0.2
              ? cornerOf(corner(a.i, b.i))
              : a.id + (b.id ?? b.wall),
        });
        break;
      }
    }
  }
  /* both open at the same time */
  const helpers = A.filter((c) => ROOM.has(c.i.type) || k.corner(c.i));
  A.forEach((a, n) => {
    if (!a.open.length) return;
    for (let m = 0; m < n; m++) {
      const b = A[m];
      if (!b.open.length || !levels(a, b) || !close(a, b, a.reach + b.reach)) continue;
      const c = cosd(a.i.rot - b.i.rot);
      /* side by side in a row, or on the two sides of a walkway */
      if (c > 0.96 || c < -FACING) continue;
      let pair = null;
      for (const o of a.open)
        pair ??= b.open
          .filter((q) => levels(o, q) && overlap(o.zone, q.zone, 0.5))
          .map((q) => [o.zone, q.zone])[0];
      if (!pair) continue;
      const x = corner(a.i, b.i);
      if (helpers.some((h) => levels(h, a) && h.quads.some((q) => toQuad(q, x) < 4))) continue;
      const [p, q] = pair.map(centre);
      out.push({
        k: 'both',
        a: b.id,
        b: a.id,
        zones: [pair[1], pair[0]],
        at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
        far: Math.hypot(a.i.x - b.i.x, a.i.y - b.i.y),
        g: cornerOf(x),
      });
    }
  });
  return out
    .filter((w) => w.k === 'gap' || !w.b || !stuckAt.has(w.a + w.b))
    .concat(lowHoods(P.items || [], k.quads));
}
/* All of outline q is more than d away from the front of part a */
function farther(a, q, d) {
  const n = [-sind(a.i.rot), cosd(a.i.rot)],
    [x, y] = toWorld(a.i, 0, a.i.d / 2);
  return q.every((p) => (p[0] - x) * n[0] + (p[1] - y) * n[1] > d);
}

/* One warning for each place, the most telling one first */
export function mergeWarnings(list) {
  const rank = { low: 0, gap: 0, hit: 1, both: 2 },
    m = new Map();
  for (const w of [...list].sort(
    (p, q) => rank[p.k] - rank[q.k] || (p.d ?? p.far) - (q.d ?? q.far),
  )) {
    const o = m.get(w.g) ?? { ...w, who: [] };
    m.set(w.g, o);
    if (w.k === 'gap') {
      o.narrow ||= w.narrow;
      if (w.stuck && !o.who.includes(w.a)) o.who.push(w.a);
    } else if (o.k === 'hit' && w.a === o.b && w.b === o.a) o.mutual = true;
  }
  return [...m.values()];
}
/* The warnings an item is part of */
export const warningsOf = (list, id) => mergeWarnings(list.filter((w) => w.a === id || w.b === id));

/* A merged warning in words. name(id) is what the user calls an item, fmt writes a length. */
export function warningText(w, name, fmt) {
  const a = name(w.a),
    b = w.b ? name(w.b) : 'the wall',
    fill = w.fill ? ' A filler between them gives room.' : '';
  if (w.k === 'low')
    return `${a} hangs ${fmt(w.d)} above ${b}. Wood above a cooktop usually needs at least ${fmt(w.least)}: check the manual of the range.`;
  if (w.k === 'both') return `${a} and ${b} hit each other when both are open.`;
  if (w.k === 'hit')
    return w.mutual
      ? `${a} and ${b} hit each other when they open.${fill}`
      : `${a} hits ${b} when it opens.${fill}`;
  const other = w.island ? 'the island' : b;
  if (!w.narrow)
    return w.d < LEAST
      ? `${a} cannot open: ${other} is right in front of it.`
      : `${a} cannot open all the way: ${other} is only ${fmt(w.d)} away.`;
  const who = w.who.length > 2 ? 'Some fronts there' : w.who.map(name).join(' and ');
  return `Only ${fmt(w.d)} between ${w.flip ? `${b} and the island` : `${a} and ${other}`}. You set ${fmt(w.walk)} as the least.${who ? ` ${who} cannot open all the way.` : ''}`;
}
/* The item a click on the warning selects */
export const warningItem = (w) => (w.flip ? w.b : w.a);
