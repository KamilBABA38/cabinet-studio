/* Moldings along cabinets and accessories inside them. Inches; same axes as geometry.js.
   Pure functions: no DOM and no app state, so they can be tested on their own.

   A molding is an item like a cabinet: w = its length, measured along its back, h = its height,
   d = how far it stands out. Its local +y points away from the cabinets. rl and rr are the lengths
   of the pieces that turn the corner at an exposed left or right end, tl and tr the angles to the
   next molding at a corner. `on` lists the cabinet fronts it runs along; as long as it is there, the
   molding follows those cabinets. `cut` is what the user changed on such a molding by dragging: l and r
   are the inches added at that end (below 0: taken off), rl and rr the length around that end. An
   upright piece has one front in `on` and `side`, its place there (see uprightPlaces). */
import { cosd, degrees, sameRot, sind, toWorld } from './geometry.js';

/* How far a toe kick stands back from the front of a cabinet */
const TOE = 3.5;
/* A light rail lies flat: its thick front edge, LIP deep, stands in front of the frame and reaches up to
   the doors, which end REVEAL above the bottom of the cabinet */
const LIP = 0.66,
  REVEAL = 0.125;
/* slot: where it goes. at: how far its back is in front of the cabinet front. */
export const MOLDS = {
  /* a crown leans: a board of 3-3/4" takes 2-3/4" of height, and one of 4-3/4" takes 3-5/8" */
  CM: { slot: 'crown', h: 2.75, d: 2.5, at: 0 },
  CM4R: { slot: 'crown', h: 3.625, d: 3, at: 0 },
  LRM8: { slot: 'rail', h: 0.8125, d: 2, at: LIP - 2 },
  TK8: { slot: 'toe', h: 4.5, d: 0.25, at: -TOE },
  FBM8: { slot: 'base', h: 4.5, d: 0.75, at: 0 },
  QR8: { slot: 'round', h: 0.75, d: 0.75, at: 0.25 - TOE },
  BM8: { slot: 'seam', up: true, w: 0.75, d: 0.375, at: 0 },
  SM8: { slot: 'scribe', up: true, w: 0.75, d: 0.25, at: 0 },
  OCM8: { slot: 'outside', up: true, w: 0.75, d: 0.75, at: 0 },
  ICM8: { slot: 'inside', up: true, w: 0.75, d: 0.75, at: 0 },
};
export const isMold = (i) => i.type === 'molding';
/* Stock length to order: around an exposed corner it is one more piece on each side */
export function moldLength(i) {
  const m = MOLDS[i.code],
    /* the back of a light rail is under the cabinet, so it is shorter than what it goes around */
    in2 = m?.slot === 'rail' ? -2 * m.at : 0;
  return m?.up ? i.h : i.w + (i.rl ? i.rl + in2 : 0) + (i.rr ? i.rr + in2 : 0);
}
/* 8 ft pieces for a length in feet, with 10% for cuts */
export const pieces = (feet) => Math.ceil((feet * 1.1) / 8);

/* Fronts of a cabinet from left to right. corner: 'L' (inside corner), 'D' (diagonal) or null;
   leg: depth of a corner cabinet along each wall. */
export function frontEdges(i, corner = null, leg = 0) {
  const w = i.w / 2,
    d = i.d / 2,
    e = (a, b, turn, n, depth) => ({
      key: i.id + ':' + n,
      a: toWorld(i, ...a),
      b: toWorld(i, ...b),
      rot: (((i.rot + turn) % 360) + 360) % 360,
      len: Math.hypot(b[0] - a[0], b[1] - a[1]),
      depth,
    });
  if (corner === 'L')
    return [
      e([-w + leg, d], [-w + leg, -d + leg], 270, 0, leg),
      e([-w + leg, -d + leg], [w, -d + leg], 0, 1, leg),
    ];
  if (corner === 'D')
    return [e([-w + leg, d], [w, -d + leg], degrees(2 * w - leg, leg - 2 * d), 0, leg)];
  return [e([-w, d], [w, d], 0, 0, i.d)];
}
const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
/* From -180 to 180; above 0 the next front turns towards this one, as in an inside corner */
const turn = (a, b) => ((b - a + 540) % 360) - 180;

/* Joins fronts that continue each other. edges: { key, a, b, rot, len, depth, z, soft, style }; soft
   ones (fillers, panels) only fill in between cabinets. A run has one door style: where it changes, the
   next run starts, and both have the same `row`. Fillers go with the cabinets next to them. */
export function moldingRuns(edges) {
  const left = [...edges],
    runs = [];
  while (left.length) {
    const r = [left.shift()],
      style = () => r.find((q) => !q.soft)?.style;
    for (let hit = true; hit;) {
      hit = false;
      for (let n = 0; n < left.length; n++) {
        const q = left[n];
        if (Math.abs(q.z - r[0].z) > 0.1 || !sameRot(q.rot, r[0].rot)) continue;
        if (!q.soft && r.some((e) => !e.soft) && q.style !== style()) continue;
        if (far(q.a, r.at(-1).b) < 0.35) r.push(q);
        else if (far(q.b, r[0].a) < 0.35) r.unshift(q);
        else continue;
        left.splice(n, 1);
        hit = true;
        break;
      }
    }
    if (r.every((q) => q.soft)) continue;
    runs.push({
      a: r[0].a,
      b: r.at(-1).b,
      rot: r[0].rot,
      z: r[0].z,
      len: far(r[0].a, r.at(-1).b),
      dl: r[0].depth,
      dr: r.at(-1).depth,
      keys: r.map((q) => q.key),
      edges: r,
      tl: 0,
      tr: 0,
      row: runs.length,
    });
  }
  for (const r of runs)
    for (const q of runs)
      if (q !== r && Math.abs(q.z - r.z) < 0.1 && far(r.b, q.a) < 0.35) {
        r.tr = q.tl = turn(r.rot, q.rot);
        r.jr = q.jl = true;
        if (sameRot(r.rot, q.rot)) {
          const old = q.row;
          for (const o of runs) if (o.row === old) o.row = r.row;
        }
      }
  return runs;
}
/* How much of the side of a run, from its front backwards, is open to view */
function returnLength(r, end, blocked) {
  const u = [cosd(r.rot), sind(r.rot)],
    s = end === 'l' ? -1 : 1,
    p = end === 'l' ? r.a : r.b,
    depth = end === 'l' ? r.dl : r.dr;
  let n = 0;
  for (let k = 0.5; k < depth; k += 0.5) {
    if (blocked(p[0] + u[0] * s * 0.6 + u[1] * k, p[1] + u[1] * s * 0.6 - u[0] * k)) break;
    n = k;
  }
  return n < 1 ? 0 : n > depth - 1 ? depth : n;
}
/* The molding `code` along a whole run. blocked(x, y): something stands there at this height. */
export function alongRun(code, r, { ceiling = 96, blocked = () => true } = {}) {
  const m = MOLDS[code],
    tan = (t) => Math.tan((t * Math.PI) / 360),
    turns = m.slot === 'crown' || m.slot === 'rail' || m.slot === 'base',
    around = (end) => {
      const n = turns && !r['j' + end] ? returnLength(r, end, blocked) + Math.min(0, m.at) : 0;
      return n > 1 ? n : 0;
    },
    rl = around('l'),
    rr = around('r'),
    /* inside corners make a line further out shorter, and one further back longer; around the end of the
       cabinets it is the other way round */
    s0 = m.at * (rl ? -1 : tan(r.tl)),
    s1 = r.len - m.at * (rr ? -1 : tan(r.tr)),
    s = (s0 + s1) / 2,
    o = m.at + m.d / 2,
    u = [cosd(r.rot), sind(r.rot)],
    z =
      m.slot === 'crown'
        ? Math.min(r.z, ceiling - m.h)
        : m.slot === 'rail'
          ? r.z + REVEAL - m.h
          : 0;
  return {
    w: s1 - s0,
    h: m.h,
    d: m.d,
    x: r.a[0] + u[0] * s - u[1] * o,
    y: r.a[1] + u[1] * s + u[0] * o,
    z,
    rot: r.rot,
    tl: r.tl,
    tr: r.tr,
    rl,
    rr,
    on: r.keys,
  };
}
/* The sizes that moldings had before they were measured from the catalog; the light rail stood upright */
const OLD = { CM: [3.75, 2.5], CM4R: [4.75, 3.25], LRM8: [2, 0.8125] };
/* Gives the moldings of an older design their real sizes, in the same place */
export function renew(items) {
  for (const i of items || []) {
    const m = isMold(i) && MOLDS[i.code];
    if (!m || i.h !== OLD[i.code]?.[0] || i.d !== OLD[i.code][1]) continue;
    if (m.slot === 'rail') {
      const back = m.at + i.d,
        out = back + (m.d - i.d) / 2,
        end = (r, t) => (r > 1 - m.at ? -m.at : back * Math.tan(((t || 0) * Math.PI) / 360)),
        l = end(i.rl, i.tl),
        r = end(i.rr, i.tr),
        s = (l - r) / 2;
      i.w -= l + r;
      i.x += cosd(i.rot) * s - sind(i.rot) * out;
      i.y += sind(i.rot) * s + cosd(i.rot) * out;
      i.z += i.h + REVEAL - m.h;
      for (const k of ['rl', 'rr']) if (i[k]) i[k] = i[k] > 1 - m.at ? i[k] + m.at : 0;
    }
    i.h = m.h;
    i.d = m.d;
  }
}
/* The shortest molding that dragging can make */
const LEAST = 3;
/* The molding `at`, which runs along its whole row, with the ends that the user dragged. An end that was
   moved is cut straight: it no longer meets the next molding or goes around the cabinet. */
export function cutTo(at, cut) {
  const { l = 0, r = 0, rl = at.rl, rr = at.rr } = cut || {},
    w = at.w + l + r;
  /* the row became too short for this cut; it counts again when the row is longer */
  if (!cut || w < LEAST - 1e-6) return { ...at, cut };
  return {
    ...at,
    cut,
    w,
    x: at.x + (cosd(at.rot) * (r - l)) / 2,
    y: at.y + (sind(at.rot) * (r - l)) / 2,
    tl: l ? 0 : at.tl,
    tr: r ? 0 : at.tr,
    /* nothing goes around an end where something else stands */
    rl: l || !at.rl ? 0 : rl,
    rr: r || !at.rr ? 0 : rr,
  };
}
const same = (a, b) => Math.abs(a - b) < 0.01;
const tidy = (cut) => (Object.keys(cut).length ? cut : undefined);
/* The cut after the end 'l' or 'r' was dragged to x, measured along the molding from the middle of
   `full`, which runs along the whole row */
export function pullEnd(full, cut, end, x) {
  const c = { ...cut },
    v = (end === 'l' ? -x : x) - full.w / 2,
    n = Math.max(v, LEAST - full.w - (c[end === 'l' ? 'r' : 'l'] || 0));
  if (same(n, 0)) delete c[end];
  else c[end] = n;
  return tidy(c);
}
/* The cut after the piece around the end 'l' or 'r' got the length n */
export function pullAround(full, cut, end, n) {
  const k = 'r' + end,
    c = { ...cut },
    v = Math.max(0, n);
  if (same(v, full[k])) delete c[k];
  else c[k] = v;
  return tidy(c);
}
/* Distance from a point to a front */
const away = (r, x, y) => {
  const u = [cosd(r.rot), sind(r.rot)],
    s = (x - r.a[0]) * u[0] + (y - r.a[1]) * u[1],
    o = (y - r.a[1]) * u[0] - (x - r.a[0]) * u[1];
  return Math.hypot(Math.max(0, -s, s - r.len), o > 0 ? o : o < -(r.dl || 24) ? -o - r.dl : 0);
};
export function nearestRun(runs, x, y, reach = 18) {
  let best = null,
    bd = reach;
  for (const r of runs) {
    const e = away(r, x, y);
    if (e < bd - 1e-6) {
      bd = e;
      best = r;
    }
  }
  return best;
}
/* How far the outside corner molding stands out from the corner it goes around */
export const WRAP = 0.22;
/* Every place where the upright piece `code` can stand. Edges also carry foot and top, the heights of the
   visible front, and low, the bottom of the side.
   Each place has `side`: 'a' or 'b' is that end of the front, 'as' or 'bs' the side of the cabinet at that
   end, along its back. p: the corner it belongs to. auto: it gets one when the molding goes everywhere.
   joint: between two fronts next to each other.
   taken(x, y, edge): something stands there. wall(x, y): that is in or behind a wall. */
export function uprightPlaces(code, runs, { taken = () => true, wall = () => false } = {}) {
  const m = MOLDS[code],
    { slot } = m,
    all = runs.flatMap((r) => r.edges),
    behind = (e, p, n) => [p[0] + sind(e.rot) * n, p[1] - cosd(e.rot) * n],
    out = [];
  for (const r of runs)
    r.edges.forEach((e, n) => {
      const u = [cosd(e.rot), sind(e.rot)];
      for (const end of ['a', 'b']) {
        const p = e[end],
          s = end === 'a' ? -1 : 1,
          outer = end === 'a' ? n === 0 : n === r.edges.length - 1,
          corner = outer && (end === 'a' ? r.tl : r.tr) > 1,
          alone = outer && !(end === 'a' ? r.jl : r.jr),
          open =
            alone &&
            returnLength(r, end === 'a' ? 'l' : 'r', (x, y) => taken(x, y, e)) >= e.depth - 0.01,
          near = (k) => wall(...behind(e, [p[0] + u[0] * s * k, p[1] + u[1] * s * k], 1));
        if (
          (slot === 'inside') === corner &&
          (outer || (slot !== 'scribe' && slot !== 'outside'))
        ) {
          const over = slot === 'outside' ? WRAP : 0,
            /* pieces at an end or in a corner stay within the front */
            x = slot === 'seam' && !outer ? 0 : -s * (m.w / 2 - over),
            o = over ? over - m.d / 2 : m.at + m.d / 2;
          out.push({
            p,
            side: end,
            on: [e.key],
            joint: !outer && end === 'b',
            auto:
              slot === 'inside' ||
              (slot === 'outside' && open) ||
              (slot === 'scribe' && alone && !open && (near(0.6) || near(1.5))),
            w: m.w,
            d: m.d,
            h: e.top - e.foot,
            z: e.foot,
            x: p[0] + u[0] * x - u[1] * o,
            y: p[1] + u[1] * x + u[0] * o,
            rot: e.rot,
          });
        }
        if (!open || (slot !== 'scribe' && slot !== 'seam')) continue;
        const back = behind(e, p, e.depth),
          /* the cabinet that stands back to back with this one */
          twin =
            slot === 'seam' &&
            all.find(
              (q) =>
                sameRot(q.rot, e.rot + 180) &&
                Math.abs(q.z - e.z) < 0.1 &&
                far(behind(q, q[end === 'a' ? 'b' : 'a'], q.depth), back) < 0.6,
            );
        if (slot === 'seam' ? !twin : !wall(...behind(e, back, 1.5))) continue;
        const [x, y] = behind(e, p, e.depth - (twin ? 0 : m.w / 2)),
          z = e.low ?? e.foot;
        out.push({
          p: back,
          side: end + 's',
          on: [e.key],
          joint: false,
          auto: !twin || e.key < twin.key,
          w: m.w,
          d: m.d,
          h: e.top - z,
          z,
          x: x + (u[0] * s * m.d) / 2,
          y: y + (u[1] * s * m.d) / 2,
          rot: (((e.rot - s * 90) % 360) + 360) % 360,
        });
      }
    });
  return out;
}
/* A place as the fields of a molding */
export const standing = ({ on, side, w, d, h, z, x, y, rot }) => ({
  on,
  side,
  w,
  d,
  h,
  z,
  x,
  y,
  rot,
});
/* The place nearest to (x, y) */
export function uprightAt(code, runs, x, y, reach = 14, opt = {}) {
  let best = null,
    bd = reach;
  for (const q of uprightPlaces(code, runs, opt)) {
    const f = Math.hypot(x - q.p[0], y - q.p[1]);
    if (f >= bd - 1e-6) continue;
    bd = f;
    best = q;
  }
  return best && standing(best);
}
/* An upright piece with the inches that the user added at its top (t) and bottom (b); below 0: taken off */
export function tallTo(at, cut) {
  const { t = 0, b = 0 } = cut || {},
    h = at.h + t + b;
  return h < LEAST - 1e-6 ? { ...at, cut } : { ...at, cut, z: at.z - b, h };
}
/* The cut of an upright piece that stands at `at` and now goes from z to z + h */
export function pullTall(at, z, h) {
  const c = { t: z + h - at.z - at.h, b: at.z - z };
  for (const k of ['t', 'b']) if (same(c[k], 0)) delete c[k];
  return tidy(c);
}
/* Two moldings of the same kind on the same place */
export function sameSpot(a, b) {
  if (MOLDS[a.code]?.slot !== MOLDS[b.code]?.slot || !sameRot(a.rot, b.rot)) return false;
  if (Math.abs(a.z - b.z) > 5) return false;
  const u = [cosd(a.rot), sind(a.rot)],
    s = (b.x - a.x) * u[0] + (b.y - a.y) * u[1],
    o = (b.y - a.y) * u[0] - (b.x - a.x) * u[1];
  return Math.abs(o) < 2 && (a.w + b.w) / 2 - Math.abs(s) > Math.min(a.w, b.w) * 0.5;
}
/* A molding of this kind already runs along one of these fronts */
export function covers(m, edges, slot) {
  if (MOLDS[m.code]?.slot !== slot) return false;
  const u = [cosd(m.rot), sind(m.rot)];
  return edges.some((e) => {
    /* also where the user made it shorter */
    if (m.on?.includes(e.key)) return true;
    if (!sameRot(e.rot, m.rot)) return false;
    const x = (e.a[0] + e.b[0]) / 2 - m.x,
      y = (e.a[1] + e.b[1]) / 2 - m.y;
    return Math.abs(x * u[0] + y * u[1]) < m.w / 2 && Math.abs(y * u[0] - x * u[1]) < 6;
  });
}
/* Keeps moldings on their cabinets after a change. find(slot) gives the runs for that kind.
   Moldings whose cabinets are gone disappear, and two that end up on one run become one. When some of
   the cabinets get another door style, the molding becomes one piece per style; copy(m) makes them.
   upright(m) is the place of an upright piece now, or null when it is gone. done: moldings that are in
   their place already (followPieces in moldparts.js). */
export function follow(items, find, place, copy, upright = () => null, done = new Set()) {
  const seen = new Set(),
    more = [],
    kept = items.filter((m) => {
      if (!isMold(m) || !m.on || done.has(m)) return true;
      if (MOLDS[m.code]?.up) {
        const at = upright(m),
          id = [m.code, m.on, m.side].join('|');
        if (!at || seen.has(id)) return false;
        seen.add(id);
        Object.assign(m, tallTo(at, m.cut));
        return true;
      }
      const slot = MOLDS[m.code]?.slot,
        name = (r) => slot + '|' + r.keys.join(),
        hits = [];
      let best = null,
        n = 0;
      for (const r of find(slot)) {
        const k = r.keys.filter((q) => m.on.includes(q)).length;
        if (k) hits.push(r);
        if (k > n) {
          n = k;
          best = r;
        }
      }
      if (!best || seen.has(name(best))) return false;
      seen.add(name(best));
      const { on, cut } = m,
        others = hits.filter((r) => r !== best && r.row === best.row),
        /* of several pieces, only the first and the last have an end that was dragged */
        fit = (r) => {
          const c = { ...cut };
          if (others.length && !r.keys.includes(on[0])) delete c.l;
          if (others.length && !r.keys.includes(on.at(-1))) delete c.r;
          return cutTo(place(m.code, r), tidy(c));
        };
      for (const r of others) more.push([name(r), copy(m), fit(r)]);
      Object.assign(m, fit(best));
      return true;
    });
  for (const [id, m, at] of more)
    if (!seen.has(id)) {
      seen.add(id);
      kept.push(Object.assign(m, at));
    }
  return kept;
}

/* ----- Profiles, seen from the left end: [distance from the back, height] ----- */
/* Part of a circle or ellipse from p to q in n steps. hollow: it bends inwards, as in a cove; it leaves p
   upwards then, and a round one arrives at q upwards. to: how much of the quarter is used. */
function bend(p, q, n, hollow, to = 90) {
  const all = (to * Math.PI) / 180,
    out = [];
  for (let k = 1; k <= n; k++) {
    const t = (k / n) * all,
      a = (1 - Math.cos(t)) / (1 - Math.cos(all)),
      b = Math.sin(t) / Math.sin(all);
    out.push(
      hollow
        ? [p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * b]
        : [p[0] + (q[0] - p[0]) * b, p[1] + (q[1] - p[1]) * a],
    );
  }
  return out;
}
/* A shallow curve from w0 to w1 whose highest or lowest point is t at c; r: how round, below 0 for a bulge */
const arc = (w0, w1, c, t, r, n) =>
  Array.from({ length: n + 1 }, (_, k) => {
    const w = w0 + ((w1 - w0) * k) / n;
    return [w, t - (w - c) ** 2 / (2 * r)];
  });
/* A crown as it lies on its back: [along the board from the top edge, from the front backwards]. It is
   turned into the place where it stands, with the top edge against the ceiling. */
function sprung(board) {
  const a = (48 * Math.PI) / 180,
    p = board.map(([w, t]) => [
      -w * Math.cos(a) - t * Math.sin(a),
      -w * Math.sin(a) + t * Math.cos(a),
    ]),
    x = Math.min(...p.map((q) => q[0])),
    y = Math.min(...p.map((q) => q[1]));
  return p.map((q) => [q[0] - x, q[1] - y]).reverse();
}
/* The front of each molding from the bottom to the top, in inches. The shapes are those of LineCraft's
   own products, measured from their specification guide of 2026. */
const FACE = {
  /* a plain cove between two edges */
  CM: sprung([
    [0, 0.27],
    [0.32, 0.02],
    ...arc(0.34, 3.44, 1.89, 0.483, 2.61, 22),
    [3.46, 0.02],
    [3.75, 0.27],
  ]),
  /* a cove that turns into a round, a step, and a small cove below it */
  CM4R: sprung([
    [0, 0.285],
    [0.34, 0.01],
    ...arc(0.38, 2.36, 1.62, 0.281, 2.86, 16),
    ...arc(2.55, 3.53, 2.97, 0.023, -1.1, 12),
    [3.71, 0.056],
    ...arc(3.75, 4.12, 4.12, 0.127, 1.1, 5),
    ...arc(4.2, 4.58, 4.12, 0.127, 0.88, 6),
    [4.6, 0.002],
    [4.75, 0.135],
  ]),
  /* a front edge with a small step, then a lower part that goes under the frame of the cabinet */
  LRM8: [
    [2, 0],
    [2, 0.655],
    [1.81, 0.655],
    [1.805, 0.69],
    ...bend([1.805, 0.69], [1.77, 0.78], 4, true),
    ...bend([1.77, 0.78], [1.7, 0.8125], 4, true),
    [1.355, 0.8125],
    [1.34, 0.7975],
    [1.34, 0.577],
    [0, 0.577],
  ],
  /* a flat board; above it a hollow, a round and a thin edge on top */
  FBM8: [
    [0.72, 0],
    [0.75, 0.03],
    [0.75, 3.81],
    [0.73, 3.83],
    [0.7, 3.86],
    [0.64, 3.9],
    [0.575, 3.94],
    [0.51, 3.975],
    [0.465, 4.015],
    [0.442, 4.06],
    ...bend([0.44, 4.1], [0.28, 4.39], 8, true),
    [0.21, 4.4],
    [0.2, 4.41],
    [0.2, 4.5],
  ],
  QR8: [[0.75, 0], ...bend([0.75, 0], [0, 0.75], 14, true).slice(0, -1)],
};
export function profile(code, h, d) {
  const face = FACE[code];
  if (face) {
    const x = d / Math.max(...face.map((q) => q[0])),
      y = h / Math.max(...face.map((q) => q[1]));
    return [
      [0, 0],
      ...face.map((q) => [q[0] * x, q[1] * y]),
      ...(face.at(-1)[0] ? [[0, h]] : []),
    ].filter((q, k, l) => !k || Math.hypot(q[0] - l[k - 1][0], q[1] - l[k - 1][1]) > 1e-6);
  }
  const e = Math.min(0.04, d / 4);
  return [
    [0, 0],
    [d - e, 0],
    [d, e],
    [d, h - e],
    [d - e, h],
    [0, h],
  ];
}
/* Rounds the corners of an outline: a point with a third number has that radius */
function rounded(p, n = 5) {
  return p.flatMap(([x, y, r], k) => {
    if (!r) return [[x, y]];
    const to = (q) => {
        const l = Math.hypot(q[0] - x, q[1] - y),
          s = Math.min(r, l * 0.49) / l;
        return [x + (q[0] - x) * s, y + (q[1] - y) * s];
      },
      a = to(p.at(k - 1)),
      b = to(p[(k + 1) % p.length]);
    return Array.from({ length: n + 1 }, (_, j) => {
      const t = j / n,
        s = 1 - t;
      return [0, 1].map((c) => s * s * a[c] + 2 * s * t * [x, y][c] + t * t * b[c]);
    });
  });
}
/* An upright piece seen from above: [x, towards the front], around its middle */
export function section(code, w, d, side = 'b') {
  const { slot } = MOLDS[code],
    x = w / 2,
    y = d / 2,
    s = side[0] === 'a' ? -1 : 1;
  if (slot === 'outside') {
    const t = WRAP;
    return rounded([
      [-x, y - t],
      [x - t, y - t],
      [x - t, -y],
      [x, -y, 0.06],
      [x, y, 0.13],
      [-x, y, 0.06],
    ]).map((q) => [q[0] * s, q[1]]);
  }
  if (slot === 'inside') {
    /* a quarter of a circle hollowed out between two thin edges */
    const e = 0.11;
    return [
      [-x, -y],
      [x, -y],
      [x, e - y],
      [x - 0.17, e - y],
      ...bend([x - 0.17, e - y], [e - x, y - 0.17], 12, false),
      [e - x, y],
      [-x, y],
    ].map((q) => [q[0] * -s, q[1]]);
  }
  /* scribe: square where it meets the wall and round towards the cabinet */
  if (slot === 'scribe')
    return [
      [x, -y],
      [x, y],
      [0.2 - x, y],
      ...bend([0.2 - x, y], [-x, y - 0.18], 8, false),
      [-x, -y],
    ].map((q) => [q[0] * s, q[1]]);
  /* batten: a dome on two low edges */
  const low = -y + d * 0.42,
    r = (x * x) / (2 * (y - low));
  return [[-x, -y], [x, -y], ...arc(x, -x, 0, y, r, 14)];
}
/* Which way a closed outline faces: for every side the direction at its start and at its end. They are
   the same where two sides meet smoothly, so that a curve is not drawn as flat strips. */
export function outward(p) {
  const at = (k) => p[(k + p.length) % p.length],
    turn = Math.sign(p.reduce((s, a, k) => s + a[0] * at(k + 1)[1] - at(k + 1)[0] * a[1], 0)),
    face = p.map((a, k) => {
      const b = at(k + 1),
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(turn * (b[1] - a[1])) / l, (turn * (a[0] - b[0])) / l];
    }),
    meet = (a, b) => {
      if (a[0] * b[0] + a[1] * b[1] < 0.82) return null;
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
      return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
    };
  return face.map((f, k) => [meet(face.at(k - 1), f) ?? f, meet(f, face[(k + 1) % p.length]) ?? f]);
}
/* Outline of the molding at distance o from its back, seen from above: around exposed ends and with
   mitred corners. Local coordinates of the item. */
export function sweep(i, o) {
  const y = -i.d / 2,
    tan = (t) => Math.tan(((t || 0) * Math.PI) / 360),
    x0 = -i.w / 2 + (i.rl ? -o : o * tan(i.tl)),
    x1 = i.w / 2 - (i.rr ? -o : o * tan(i.tr)),
    out = [
      [x0, y + o],
      [x1, y + o],
    ];
  if (i.rl) out.unshift([x0, y - i.rl]);
  if (i.rr) out.push([x1, y - i.rr]);
  return out;
}

/* ----- Accessories in or under a cabinet ----- */
/* kind: tray (roll-out), bin (trash organizer), rack (glasses); w: the cabinet width it is made for */
export function accessoryKind(code) {
  const m = /^(ROT|TCO|GR)(\d+)/i.exec(code);
  return m && { kind: { ROT: 'tray', TCO: 'bin', GR: 'rack' }[m[1].toUpperCase()], w: +m[2] };
}
const HOLDS = {
  tray: new Set(['base', 'basefull', 'tall', 'waste', 'sink', 'vanitycombo']),
  bin: new Set(['base', 'basefull', 'waste']),
  rack: new Set(['wall', 'wallglass', 'wallopen']),
};
export const holds = (i, code) => {
  const a = accessoryKind(code);
  return !!a && HOLDS[a.kind].has(i.type) && i.w >= a.w && i.w < a.w + 3;
};
/* Where the accessories of a cabinet are: { code, kind, x, y, w, h, d }, x from the middle of the
   cabinet and y from its bottom */
export function accessoryBoxes(i, sizeOf) {
  const list = (i.acc || []).flatMap((a) => Array.from({ length: a.q }, () => a.code)),
    kind = (k) => list.filter((c) => accessoryKind(c)?.kind === k),
    out = [],
    trays = kind('tray'),
    top = i.type === 'tall' ? 50 : i.h - (i.type === 'basefull' ? 1 : 7.5),
    gap = (top - 5.5) / Math.max(1, trays.length);
  trays.forEach((code, n) => {
    const s = sizeOf(code);
    out.push({ code, kind: 'tray', x: 0, y: 5.5 + n * gap, ...s });
  });
  for (const code of kind('bin')) out.push({ code, kind: 'bin', x: 0, y: 5.5, ...sizeOf(code) });
  for (const code of kind('rack')) {
    const s = sizeOf(code);
    out.push({ code, kind: 'rack', x: 0, y: -s.h, ...s });
  }
  return out.map((b) => ({ ...b, w: Math.min(b.w, i.w - 1.5), d: Math.min(b.d, i.d - 1) }));
}
