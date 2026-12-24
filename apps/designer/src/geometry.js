/* Room geometry: walls at any angle, what stands on them, and snapping.
   Inches; x to the right, y from back to front. Angles in degrees, clockwise on the plan.
   Pure functions: no DOM and no app state, so they can be tested on their own.

   A room is a rectangle { w, d } or, when it has `pts`, a closed outline. Corners run clockwise, and
   `open: true` on a corner means there is no wall from it to the next one.
   A "face" is one side of a wall that things can stand against. Seen from the room, `a` is its left
   end, `u` points to the right along it and `n` points into the room. */

export const WALL = 4.5;
const norm = (a) => ((a % 360) + 360) % 360;
export const cosd = (a) =>
  norm(a) % 90 ? Math.cos((a * Math.PI) / 180) : [1, 0, -1, 0][norm(a) / 90];
export const sind = (a) =>
  norm(a) % 90 ? Math.sin((a * Math.PI) / 180) : [0, 1, 0, -1][norm(a) / 90];
export const degrees = (x, y) =>
  norm(Math.round((Math.atan2(y, x) * 180 * 1e4) / Math.PI) / 1e4) % 360;
export const sameRot = (a, b) => Math.abs(norm(a - b + 180) - 180) < 0.05;
const square = (a) => Math.abs(a - Math.round(a / 90) * 90) < 0.05;
const clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));
const near = (a, b, t = 0.6) => Math.hypot(a.x - b.x, a.y - b.y) < t;

/* ----- Items ----- */
export const toWorld = (i, lx, ly) => [
  i.x + lx * cosd(i.rot) - ly * sind(i.rot),
  i.y + lx * sind(i.rot) + ly * cosd(i.rot),
];
/* Size of an item measured along x and y after turning it */
export const ext = (i, r = i.rot) => {
  const c = Math.abs(cosd(r)),
    s = Math.abs(sind(r));
  return [i.w * c + i.d * s, i.w * s + i.d * c];
};
export function box(i) {
  const [a, b] = ext(i);
  return { x0: i.x - a / 2, x1: i.x + a / 2, y0: i.y - b / 2, y1: i.y + b / 2 };
}
/* Two convex outlines overlap by more than e in every direction */
export function overlap(p, q, e) {
  for (const s of [p, q])
    for (let k = 0; k < s.length; k++) {
      const a = s[k],
        b = s[(k + 1) % s.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-6) continue;
      const nx = (a[1] - b[1]) / l,
        ny = (b[0] - a[0]) / l,
        P = p.map((v) => v[0] * nx + v[1] * ny),
        Q = q.map((v) => v[0] * nx + v[1] * ny);
      if (Math.max(...P) - Math.min(...Q) <= e || Math.max(...Q) - Math.min(...P) <= e)
        return false;
    }
  return true;
}

/* ----- Outline ----- */
export const outline = (R) =>
  R.pts ?? [
    { x: 0, y: 0 },
    { x: R.w, y: 0 },
    { x: R.w, y: R.d },
    { x: 0, y: R.d },
  ];
const area2 = (p) =>
  p.reduce((s, a, i) => {
    const b = p[(i + 1) % p.length];
    return s + a.x * b.y - b.x * a.y;
  }, 0);
export const floorArea = (R) => Math.abs(area2(outline(R))) / 2;
export function inside(p, x, y) {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i],
      b = p[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
}
export function segDist(a, b, x, y) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    l = dx * dx + dy * dy,
    t = l ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l)) : 0;
  return Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
}
export const edgeDist = (p, x, y) =>
  Math.min(...p.map((a, i) => segDist(a, p[(i + 1) % p.length], x, y)));
const side = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
export const cross = (a, b, c, d) =>
  side(a, b, c) * side(a, b, d) < -1e-9 && side(c, d, a) * side(c, d, b) < -1e-9;
/* Walls of the outline run through each other, or lie on top of each other */
export function tangled(p) {
  const n = p.length;
  if (n < 3 || Math.abs(area2(p)) < 200) return true;
  for (let i = 0; i < n; i++) {
    if (near(p[i], p[(i + 1) % n], 0.5)) return true;
    for (let j = i + 1; j < n; j++) {
      if (cross(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) return true;
      if (
        (j + 1) % n !== i &&
        j !== i + 1 &&
        (segDist(p[i], p[(i + 1) % n], p[j].x, p[j].y) < 0.5 ||
          segDist(p[j], p[(j + 1) % n], p[i].x, p[i].y) < 0.5)
      )
        return true;
    }
  }
  return false;
}
/* Corners in clockwise order, so that walls face into the room */
export function clockwise(p) {
  if (area2(p) >= 0) return p;
  const n = p.length;
  return p.map((_, j) => {
    const q = { ...p[n - 1 - j] };
    delete q.open;
    if (p[(2 * n - 2 - j) % n].open) q.open = true;
    return q;
  });
}
/* A plain rectangle needs no outline: { w, d } says it all */
export const isRect = (p) =>
  p.length === 4 &&
  !p.some((q) => q.open) &&
  p.every((a, i) => {
    const b = p[(i + 1) % 4];
    return sameRot(degrees(b.x - a.x, b.y - a.y), i * 90);
  });

/* ----- Faces ----- */
function face(a, b, o) {
  const rot = degrees(b.x - a.x, b.y - a.y),
    u = [cosd(rot), sind(rot)];
  return {
    a,
    b,
    rot,
    u,
    n: [-u[1], u[0]],
    len: Math.hypot(b.x - a.x, b.y - a.y),
    c: [(a.x + b.x) / 2, (a.y + b.y) / 2],
    ...o,
  };
}
export function faces(P) {
  const p = outline(P.room),
    out = p.map((a, i) =>
      face(a, p[(i + 1) % p.length], {
        key: 's' + i,
        side: i,
        t: WALL,
        open: !!a.open,
        plain: !P.room.pts,
        h: P.room.h,
      }),
    );
  for (const w of P.walls || []) {
    const f = face({ x: w.ax, y: w.ay }, { x: w.bx, y: w.by }, {}),
      k = w.t / 2,
      off = (q, s) => ({ x: q.x + f.n[0] * k * s, y: q.y + f.n[1] * k * s }),
      o = { wall: w.id, t: w.t, h: Math.min(w.h || P.room.h, P.room.h) };
    out.push(
      face(off(f.a, 1), off(f.b, 1), { ...o, key: w.id + ':a', twin: w.id + ':b' }),
      face(off(f.b, -1), off(f.a, -1), { ...o, key: w.id + ':b', twin: w.id + ':a' }),
    );
  }
  return out;
}
export const along = (f, x, y) => (x - f.a.x) * f.u[0] + (y - f.a.y) * f.u[1];
export const off = (f, x, y) => (x - f.a.x) * f.n[0] + (y - f.a.y) * f.n[1];
export const at = (f, s, d) => [f.a.x + f.u[0] * s + f.n[0] * d, f.a.y + f.u[1] * s + f.n[1] * d];
/* Where an item is on a face: s0 to s1 from the left end, d0 = gap to the wall */
export function span(i, f) {
  const [w, d] = ext(i, i.rot - f.rot),
    s = along(f, i.x, i.y);
  return { s0: s - w / 2, s1: s + w / 2, d0: off(f, i.x, i.y) - d / 2 };
}
/* An item stands against a face, with its back or with a side */
export function touching(i, f) {
  if (f.open || !square(i.rot - f.rot)) return false;
  const q = span(i, f);
  if (q.d0 >= 1) return false;
  return f.plain || (q.d0 > -6 && q.s1 > 0.5 && q.s0 < f.len - 0.5);
}
/* The face a window or door belongs to */
export function hostOf(i, F) {
  let best,
    bd = 1e9;
  for (const f of F) {
    if (f.open || !sameRot(i.rot, f.rot)) continue;
    const e = Math.abs(off(f, i.x, i.y) + i.d / 2),
      s = along(f, i.x, i.y);
    if (!f.plain && (e > 3 || s < -1 || s > f.len + 1)) continue;
    if (e < bd) {
      bd = e;
      best = f;
    }
  }
  return best;
}
/* Footprint of a free-standing wall. Ends that meet another one are extended to close the corner. */
export function wallQuad(w, all = []) {
  const f = face({ x: w.ax, y: w.ay }, { x: w.bx, y: w.by }, {}),
    k = w.t / 2,
    meets = (p) =>
      all.some(
        (o) =>
          o.id !== w.id &&
          (near(p, { x: o.ax, y: o.ay }) || near(p, { x: o.bx, y: o.by })) &&
          !sameRot(2 * degrees(o.bx - o.ax, o.by - o.ay), 2 * f.rot),
      ),
    s0 = meets(f.a) ? -k : 0,
    s1 = f.len + (meets(f.b) ? k : 0);
  return [at(f, s0, -k), at(f, s1, -k), at(f, s1, k), at(f, s0, k)];
}
/* An item pokes out of the outline by more than e */
export function outOfRoom(p, rects, e) {
  return rects.some(
    (q) =>
      q.some(([x, y]) => !inside(p, x, y) && edgeDist(p, x, y) > e) ||
      p.some((v) => {
        /* a wall corner that stands inside the item */
        let m = 1e9;
        const s = area2(q.map(([x, y]) => ({ x, y }))) < 0 ? -1 : 1;
        for (let k = 0; k < q.length; k++) {
          const a = q[k],
            b = q[(k + 1) % q.length],
            l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          m = Math.min(m, (s * ((b[0] - a[0]) * (v.y - a[1]) - (b[1] - a[1]) * (v.x - a[0]))) / l);
        }
        return m > e;
      }),
  );
}

/* ----- Snapping ----- */
/* k: { open, corner, thin, hit(q) = same height as i, isOpen(q) } */
export function snapItem(P, F, i, px, py, k) {
  const solid = F.filter((f) => !f.open),
    o = { x: px, y: py, rot: i.rot };
  let f = null,
    fd = 1e9;
  for (const g of solid) {
    const s = along(g, px, py),
      d = Math.hypot(Math.max(0, -s, s - g.len), off(g, px, py));
    if (d < fd - 1e-6) {
      fd = d;
      f = g;
    }
  }
  if (k.open) {
    if (!f) return o;
    let s = clamp(Math.round(along(f, px, py)), i.w / 2, f.len - i.w / 2);
    for (const q of P.items)
      if (q.id !== i.id && !k.isOpen(q) && sameRot(q.rot, f.rot) && touching(q, f)) {
        const c = along(f, q.x, q.y);
        if (Math.abs(c - s) < 2.5) {
          s = c;
          break;
        }
      }
    const [x, y] = at(f, s, -f.t / 2);
    return { x, y, rot: f.rot, d: f.t };
  }
  if (k.corner) {
    let best = null,
      bd = 30;
    for (const a of solid)
      for (const g of solid) {
        if (!sameRot(g.rot, a.rot + 90)) continue;
        const s = along(a, g.a.x, g.a.y),
          [x, y] = at(a, s, 0),
          t = along(g, x, y);
        if (s < -1 || s > a.len + 1 || t < -1 || t > g.len - 12) continue;
        const c = at(g, t + i.w / 2, i.d / 2),
          e = Math.hypot(px - c[0], py - c[1]);
        if (e < bd) {
          bd = e;
          best = { x: c[0], y: c[1], rot: g.rot };
        }
      }
    if (best) return best;
  }
  let lock = false;
  if (f && !k.thin) {
    const s = along(f, px, py),
      d = off(f, px, py);
    lock = d < i.d / 2 + 9 && d > -i.d / 2 - f.t && s > -i.w / 2 && s < f.len + i.w / 2;
  }
  /* Work in a frame turned with the item, where everything square to it is axis-aligned */
  const R = lock ? f.rot : i.rot,
    c = cosd(R),
    n = sind(R),
    O = lock ? f.a : { x: 0, y: 0 },
    loc = (x, y) => [(x - O.x) * c + (y - O.y) * n, (y - O.y) * c - (x - O.x) * n],
    hx = i.w / 2,
    hy = i.d / 2,
    X = [],
    Y = [];
  o.rot = R;
  let [x, y] = loc(px, py),
    lo = -1e9,
    hi = 1e9;
  if (lock) {
    y = hy;
    lo = hx;
    hi = f.len - hx;
    /* sharp corners leave less room at the back of a cabinet */
    for (const g of solid) {
      const cut = (turn) =>
        turn > 90.05 && turn < 179 ? i.d / Math.tan(((180 - turn) * Math.PI) / 180) : 0;
      if (g !== f && near(g.b, f.a)) lo = hx + cut(norm(f.rot - g.rot));
      if (g !== f && near(g.a, f.b)) hi = f.len - hx - cut(norm(g.rot - f.rot));
    }
    X.push([lo, 3], [hi, 3]);
  }
  for (const g of solid) {
    if (!square(g.rot - R)) continue;
    const a = loc(g.a.x, g.a.y),
      b = loc(g.b.x, g.b.y),
      q = Math.round(norm(g.rot - R) / 90) % 4,
      m = q % 2,
      e0 = Math.min(a[m], b[m]),
      e1 = Math.max(a[m], b[m]),
      v = m ? y : x,
      h = m ? hy : hx;
    if (v + h < e0 - 3 || v - h > e1 + 3) continue;
    if (q === 0) Y.push([a[1] + hy, 3]);
    if (q === 2) Y.push([a[1] - hy, 3]);
    if (q === 1) X.push([a[0] - hx, 3]);
    if (q === 3) X.push([a[0] + hx, 3]);
  }
  for (const q of P.items) {
    if (q.id === i.id || !square(q.rot - R)) continue;
    const [qx, qy] = loc(q.x, q.y);
    if (k.isOpen(q)) {
      if (sameRot(q.rot, R)) X.push([qx, 1.5]);
      continue;
    }
    const [w, d] = ext(q, Math.round(norm(q.rot - R) / 90) * 90),
      x0 = qx - w / 2,
      x1 = qx + w / 2,
      y0 = qy - d / 2,
      y1 = qy + d / 2,
      ny = y0 - 3 < y + hy && y1 + 3 > y - hy,
      nx = x0 - 3 < x + hx && x1 + 3 > x - hx;
    if (k.hit(q)) {
      if (ny) X.push([x0 - hx, 5], [x1 + hx, 5]);
      if (nx) Y.push([y0 - hy, 5], [y1 + hy, 5]);
      if (ny) Y.push([y0 + hy, 2.5], [y1 - hy, 2.5]);
      if (nx) X.push([x0 + hx, 2.5], [x1 - hx, 2.5]);
    } else if (sameRot(q.rot, R) && nx && ny) {
      X.push([x0 + hx, 1.5], [x1 - hx, 1.5], [qx, 1.5]);
      Y.push([y0 + hy, 1.5], [y1 - hy, 1.5], [qy, 1.5]);
    }
  }
  const pick = (v, a) => {
    let best = null,
      bd = 1e9;
    for (const [t, m] of a) {
      const e = Math.abs(t - v);
      if (e < m && e < bd) {
        bd = e;
        best = t;
      }
    }
    return best ?? Math.round(v * 4) / 4;
  };
  x = clamp(pick(x, X), lo, hi);
  if (!lock) y = pick(y, Y);
  o.x = O.x + x * c - y * n;
  o.y = O.y + x * n + y * c;
  return o;
}

/* ----- Drawing walls ----- */
/* Next corner while drawing: from the last corner towards the pointer, at a tidy angle and length.
   step: allowed angles (0 = any), dir: direction of the previous wall, guides: corners to line up
   with, F: faces to stop at, tol: how close counts, in inches */
export function aim(from, x, y, { step = 15, dir = null, guides = [], F = [], tol = 4 } = {}) {
  let a = degrees(x - from.x, y - from.y);
  if (step) {
    const c = [];
    for (let k = 0; k < 360; k += step) c.push(k);
    if (dir != null) for (let k = 0; k < 360; k += Math.max(step, 45)) c.push(norm(dir + k));
    a = c.reduce((p, q) => {
      const d = (v) => Math.abs(norm(a - v + 180) - 180);
      return d(q) < d(p) - 1e-6 ? q : p;
    });
  }
  const u = [cosd(a), sind(a)],
    L = Math.max(0, (x - from.x) * u[0] + (y - from.y) * u[1]);
  /* whole inches across or down the plan, so that the room as a whole keeps round sizes */
  const m = Math.max(Math.abs(u[0]), Math.abs(u[1]));
  let l = Math.round(L * m) / m,
    bd = tol;
  const t = (v) => {
    if (v > 1 && Math.abs(v - L) < bd) {
      bd = Math.abs(v - L);
      l = v;
    }
  };
  for (const g of guides) {
    if (Math.abs(u[0]) > 0.1) t((g.x - from.x) / u[0]);
    if (Math.abs(u[1]) > 0.1) t((g.y - from.y) / u[1]);
  }
  for (const f of F) {
    const v = u[0] * f.n[0] + u[1] * f.n[1];
    if (f.open || Math.abs(v) < 0.05) continue;
    const q = -off(f, from.x, from.y) / v,
      s = along(f, from.x + u[0] * q, from.y + u[1] * q);
    if (s > -1 && s < f.len + 1) t(q);
  }
  return { x: from.x + u[0] * l, y: from.y + u[1] * l };
}
/* Angle between two walls that meet, measured inside the room: 90 is a square corner */
export const cornerAngle = (p, k) => {
  const n = p.length,
    a = p[(k + n - 1) % n],
    b = p[k],
    c = p[(k + 1) % n];
  return norm(180 - (degrees(c.x - b.x, c.y - b.y) - degrees(b.x - a.x, b.y - a.y)));
};

/* ----- Changing the outline. All return a new list of corners. ----- */
const meet = (p, r, q, s) => {
  const D = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(D) < 0.02) return null;
  const t = ((q.x - p.x) * s[1] - (q.y - p.y) * s[0]) / D;
  return { x: p.x + r[0] * t, y: p.y + r[1] * t };
};
/* Moves a wall sideways by v inches into the room. The walls next to it get longer or shorter. */
export function pushSide(p, k, v) {
  const n = p.length,
    a = p[k],
    b = p[(k + 1) % n],
    z = p[(k + n - 1) % n],
    c = p[(k + 2) % n],
    r = degrees(b.x - a.x, b.y - a.y),
    u = [cosd(r), sind(r)],
    m = { x: a.x - u[1] * v, y: a.y + u[0] * v },
    e = { x: b.x - u[1] * v, y: b.y + u[0] * v },
    A =
      meet(
        m,
        u,
        z,
        [a.x - z.x, a.y - z.y].map((q) => q / Math.hypot(a.x - z.x, a.y - z.y)),
      ) ?? m,
    B =
      meet(
        m,
        u,
        c,
        [b.x - c.x, b.y - c.y].map((q) => q / Math.hypot(b.x - c.x, b.y - c.y)),
      ) ?? e;
  return p.map((q, i) =>
    i === k ? { ...q, ...A } : i === (k + 1) % n ? { ...q, ...B } : { ...q },
  );
}
/* Gives a wall a new length. Its left end stays; the walls after it move along until one parallel to
   it takes up the difference, so square rooms stay square. */
export function setLength(p, k, len) {
  const n = p.length,
    a = p[k],
    b = p[(k + 1) % n],
    r = degrees(b.x - a.x, b.y - a.y),
    d = len - Math.hypot(b.x - a.x, b.y - a.y),
    out = p.map((q) => ({ ...q })),
    move = [];
  for (let j = 1; j < n; j++) {
    const i = (k + j) % n,
      q = p[i],
      w = p[(i + 1) % n];
    move.push(i);
    const e = degrees(w.x - q.x, w.y - q.y);
    if (sameRot(e, r) || sameRot(e, r + 180)) break;
    if (j === n - 1) move.length = 1;
  }
  for (const i of move) {
    out[i].x += cosd(r) * d;
    out[i].y += sind(r) * d;
  }
  return out;
}
/* Turns wall k around its left end until the corner there measures deg */
export function setAngle(p, k, deg) {
  const n = p.length,
    a = p[k],
    b = p[(k + 1) % n],
    z = p[(k + n - 1) % n],
    r = degrees(a.x - z.x, a.y - z.y) + 180 - deg,
    l = Math.hypot(b.x - a.x, b.y - a.y);
  return p.map((q, i) =>
    i === (k + 1) % n ? { ...q, x: a.x + cosd(r) * l, y: a.y + sind(r) * l } : { ...q },
  );
}
/* The same around its right end */
export function setAngleEnd(p, k, deg) {
  const n = p.length,
    a = p[k],
    b = p[(k + 1) % n],
    c = p[(k + 2) % n],
    r = degrees(c.x - b.x, c.y - b.y) - 180 + deg,
    l = Math.hypot(b.x - a.x, b.y - a.y);
  return p.map((q, i) =>
    i === k ? { ...q, x: b.x - cosd(r) * l, y: b.y - sind(r) * l } : { ...q },
  );
}
export function splitSide(p, k) {
  const a = p[k],
    b = p[(k + 1) % p.length],
    m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  if (a.open) m.open = true;
  return [...p.slice(0, k + 1), m, ...p.slice(k + 1)].map((q) => ({ ...q }));
}

/* ----- Keeping things on their wall while the wall moves ----- */
export function attach(P, isOpen) {
  const F = faces(P),
    out = [];
  for (const i of P.items) {
    const f = isOpen(i) ? hostOf(i, F) : F.find((f) => sameRot(i.rot, f.rot) && touching(i, f));
    if (f) out.push({ i, key: f.key, s: along(f, i.x, i.y), d: off(f, i.x, i.y) });
  }
  return out;
}
export function reattach(P, list) {
  const F = new Map(faces(P).map((f) => [f.key, f]));
  for (const { i, key, s, d } of list) {
    const f = F.get(key);
    if (!f) continue;
    [i.x, i.y] = at(f, clamp(s, i.w / 2, f.len - i.w / 2), d);
    i.rot = f.rot;
  }
}

/* The point of the floor farthest from every wall, used to aim lights and cameras */
export function heart(R) {
  if (!R.pts) return [R.w / 2, R.d / 2];
  let best = [R.w / 2, R.d / 2],
    bd = -1;
  for (let a = 1; a < 24; a++)
    for (let b = 1; b < 24; b++) {
      const x = (R.w * a) / 24,
        y = (R.d * b) / 24;
      if (!inside(R.pts, x, y)) continue;
      const d = edgeDist(R.pts, x, y);
      if (d > bd) {
        bd = d;
        best = [x, y];
      }
    }
  return best;
}
export const inRoom = (R, x, y, m = 0) =>
  R.pts
    ? inside(R.pts, x, y) && edgeDist(R.pts, x, y) >= m
    : x >= m && y >= m && x <= R.w - m && y <= R.d - m;
/* No wall stands between two points */
export const sees = (F, a, b) => !F.some((f) => !f.open && !(f.h < 60) && cross(a, b, f.a, f.b));
