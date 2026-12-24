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
/* The room for walls drawn in one go. One wall gets a floor in front of it, two walls the floor
   between them, and the sides without a wall are open. */
export function openRoom(p, depth = 120, other = false) {
  const c = p.map(({ x, y }) => ({ x, y })),
    [a, b] = c;
  if (c.length === 2) {
    /* the room lies below a wall drawn across the plan, and to the right of one drawn down it */
    const r = degrees(b.x - a.x, b.y - a.y),
      n = [-sind(r), cosd(r)],
      s = (n[1] > 0.01 || (Math.abs(n[1]) <= 0.01 && n[0] > 0)) !== other ? 1 : -1,
      q = [n[0] * s * depth, n[1] * s * depth];
    c.push({ x: b.x + q[0], y: b.y + q[1] }, { x: a.x + q[0], y: a.y + q[1] });
    for (const k of [1, 2, 3]) c[k].open = true;
  } else {
    const z = c.at(-1);
    z.open = true;
    if (c.length === 3) {
      const t = Math.abs(sind(degrees(b.x - a.x, b.y - a.y) - degrees(z.x - b.x, z.y - b.y)));
      if (t > 0.4) c.push({ x: a.x + z.x - b.x, y: a.y + z.y - b.y, open: true });
    }
  }
  return clockwise(c);
}
/* The smallest closed rooms that walls make together, as [outline, walls]. Rooms can share a wall. */
function closedRooms(walls) {
  let all = walls;
  /* walls with a loose end close nothing */
  for (let n = -1; n !== all.length;) {
    n = all.length;
    all = all.filter((w) =>
      ['a', 'b'].every((e) => endsAt(all, { x: w[e + 'x'], y: w[e + 'y'] }, w.id).length),
    );
  }
  const steps = all.flatMap((w) => [
      { w, e: 'a', o: 'b' },
      { w, e: 'b', o: 'a' },
    ]),
    from = (s) => ({ x: s.w[s.e + 'x'], y: s.w[s.e + 'y'] }),
    to = (s) => ({ x: s.w[s.o + 'x'], y: s.w[s.o + 'y'] }),
    rot = (s) => degrees(to(s).x - from(s).x, to(s).y - from(s).y),
    done = new Set(),
    out = [];
  for (const s0 of steps) {
    if (done.has(s0)) continue;
    const p = [];
    /* turn right as sharply as possible at every corner: clockwise around the nearest floor */
    for (let s = s0; !done.has(s);) {
      done.add(s);
      p.push(s);
      const turn = (q) => norm(rot(q) - rot(s) + 180);
      s = steps
        .filter((q) => q.w !== s.w && near(from(q), to(s)))
        .reduce((m, q) => (turn(q) > turn(m) ? q : m));
    }
    const o = p.map(from);
    if (area2(o) > 0 && !tangled(o)) out.push([o, p.map((s) => s.w)]);
  }
  return out;
}
/* Walls that face one open floor, from corner p of wall w. hand: the floor lies on the right (1) or on
   the left (-1). Walls that are not in `left` have their floor already, but can also be the side of
   this one. Returns the corners and the walls. */
function openWalls(all, left, w, p, hand) {
  const pts = [p],
    walls = [];
  for (let n = endsAt([w], p)[0]; n;) {
    walls.push(n.w);
    const a = pts.at(-1),
      q = { x: n.w[n.o + 'x'], y: n.w[n.o + 'y'] },
      way = degrees(q.x - a.x, q.y - a.y);
    pts.push(q);
    n = endsAt(all, q)
      .filter((m) => !walls.includes(m.w))
      .map((m) => ({
        ...m,
        turn: hand * (norm(degrees(m.w[m.o + 'x'] - q.x, m.w[m.o + 'y'] - q.y) - way + 180) - 180),
      }))
      .filter((m) => left.has(m.w) || m.turn > 10)
      .sort((m, k) => k.turn - m.turn)[0];
  }
  return { pts, walls, ok: walls.every((m) => left.has(m)) || area2(pts) * hand > 0 };
}
/* Walls that stand outside the room are a room of their own: connected ones share one floor.
   Returns a list of outlines like room.pts. */
export function wallFloors(P) {
  const walls = P.walls || [],
    room = outline(P.room),
    left = new Set(
      walls.filter((w) => {
        const m = [(w.ax + w.bx) / 2, (w.ay + w.by) / 2];
        return !inside(room, ...m) && edgeDist(room, ...m) > w.t;
      }),
    ),
    out = [];
  const outside = [...left];
  for (const [f, all] of closedRooms(outside)) {
    out.push(f);
    for (const w of all) left.delete(w);
  }
  while (left.size) {
    /* begin at a loose end when there is one */
    const start = [...left].flatMap((w) => [
        { w, p: { x: w.ax, y: w.ay } },
        { w, p: { x: w.bx, y: w.by } },
      ]),
      { w: w0, p: p0 } =
        start.find((q) => endsAt(outside, q.p).length === 1) ??
        start.find((q) => endsAt([...left], q.p).length === 1) ??
        start[0],
      [best] = [
        openWalls(outside, left, w0, p0, 1),
        openWalls(outside, left, w0, p0, -1),
        openWalls([...left], left, w0, p0, 1),
      ]
        .filter((q) => q.ok)
        .sort((q, k) => k.walls.length - q.walls.length),
      p = best.pts;
    for (const w of best.walls) left.delete(w);
    let f = openRoom(p);
    if (p.length === 2) {
      /* the side with cabinets, or else the one away from the room */
      const a = face(p[0], p[1], {}),
        n = (P.items || []).reduce((s, i) => {
          const o = off(a, i.x, i.y),
            t = along(a, i.x, i.y);
          return Math.abs(o) < 40 && t > 0 && t < a.len ? s + Math.sign(o) : s;
        }, 0),
        mid = (q) => [(q[0].x + q[2].x) / 2, (q[0].y + q[2].y) / 2];
      const g = openRoom(p, 120, true);
      if (n ? off(a, ...mid(f)) * n < 0 : inside(room, ...mid(f)) && !inside(room, ...mid(g)))
        f = g;
    }
    if (!tangled(f)) out.push(f);
  }
  return out;
}
/* The floors that the walls make by themselves, as if there were no room yet */
const FAR = [1e7, 1e7 + 1, 1e7 + 2].map((x, k) => ({ x, y: 1e7 + (k % 2) }));
export const floorsOfWalls = (P) => wallFloors({ ...P, room: { pts: FAR } });
/* The largest of them as an outline without walls of its own. null: there is none, or an item would
   stand outside. */
export function roomOfWalls(P, inWall = () => false, always = false) {
  const all = floorsOfWalls(P);
  if (
    !all.length ||
    (!always && P.items.some((i) => !inWall(i) && !all.some((p) => inside(p, i.x, i.y))))
  )
    return null;
  const size = (p) => Math.abs(area2(p));
  return all
    .reduce((a, b) => (size(b) > size(a) + 1 ? b : a))
    .map(({ x, y }) => ({ x, y, open: true }));
}
/* Ends of the outside walls where an open side starts */
export const openEnds = (p) =>
  p.flatMap((q, k) => {
    const n = p.length,
      out = [];
    if (q.open && !p[(k + n - 1) % n].open) out.push({ x: q.x, y: q.y, k, fwd: true });
    if (!q.open && p[(k + n - 1) % n].open) out.push({ x: q.x, y: q.y, k, fwd: false });
    return out;
  });
/* Goes on drawing the outside walls from an open end (from openEnds) through the points q.
   Returns the new outline, or nothing when the walls would not leave a proper room. */
export function extendOutline(p, end, q) {
  const n = p.length,
    r = Array.from({ length: n }, (_, j) => ({ ...p[(end.k + (end.fwd ? j : -j) + n) % n] })),
    /* open corners after the end, up to where the walls go on */
    m = r.findIndex((v, j) => j && !(end.fwd ? v.open : r[(j + 1) % n].open)),
    spare = r.slice(1, m < 0 ? n : m),
    rest = r.slice(m < 0 ? n : m),
    add = q.map(({ x, y }) => ({ x, y })),
    strip = (a) => a.map(({ x, y }) => ({ x, y })),
    closes = rest.length && near(add.at(-1), rest[0]);
  if (closes) add.pop();
  /* side j runs from corner j to the next one */
  const build = (keep) => {
    const pts = [...strip([r[0]]), ...add, ...(closes ? [] : strip(keep)), ...strip(rest)],
      open = pts.map((_, j) => !closes && j >= add.length && j <= add.length + keep.length),
      was = rest.map((v, j) => (end.fwd ? !!v.open : !!rest[j + 1]?.open));
    rest.forEach((_, j) => {
      if (j < rest.length - 1) open[pts.length - rest.length + j] = was[j];
    });
    /* the side back to the end the drawing started from */
    if (rest.length) open[pts.length - 1] = false;
    const out = end.fwd
      ? pts.map((v, j) => (open[j] ? { ...v, open: true } : v))
      : pts.map((_, j) => {
          const i = pts.length - 1 - j;
          return open[(i + pts.length - 1) % pts.length] ? { ...pts[i], open: true } : pts[i];
        });
    return out;
  };
  for (const keep of [spare, []]) {
    const o = build(keep);
    if (!tangled(o) && area2(o) > 0) return o;
  }
  return null;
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
    const q = wallQuad(w, P.walls).map(([x, y]) => ({ x, y })),
      o = { wall: w.id, t: w.t, h: Math.min(w.h || P.room.h, P.room.h) };
    out.push(
      face(q[3], q[2], { ...o, key: w.id + ':a', twin: w.id + ':b' }),
      face(q[1], q[0], { ...o, key: w.id + ':b', twin: w.id + ':a' }),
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
  /* a plain room: anything but what stands outside, at walls of its own */
  if (f.plain) return q.d0 > -i.w - i.d;
  return q.d0 > -6 && q.s1 > 0.5 && q.s0 < f.len - 0.5;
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
/* Which side of the wall of face f, at s inches along it, is in a room when the other side is outside.
   null: it is between two rooms, or in none. A wall that the user drew is an outside wall where only
   one of its sides has a floor. */
export function roomSide(P, f, F = faces(P), s = f.len / 2) {
  if (!f.wall) return f;
  const floors = [outline(P.room), ...wallFloors(P)],
    has = (q, s) => floors.some((p) => inside(p, ...at(q, s, 3))),
    back = F.find((q) => q.key === f.twin),
    here = has(f, s);
  return here === has(back, back.len * (1 - s / f.len)) ? null : here ? f : back;
}
/* The side of its wall from which window i looks out of the room, or null when it is between two rooms */
export function outsideFace(P, i, F = faces(P)) {
  const f = hostOf(i, F);
  return f ? roomSide(P, f, F, along(f, i.x, i.y)) : null;
}
/* Footprint of a free-standing wall: start and end on its left side, then end and start on its right.
   Where walls meet at a corner, each side stops exactly where it runs into the side of the next wall. */
export function wallQuad(w, all = []) {
  const f = face({ x: w.ax, y: w.ay }, { x: w.bx, y: w.by }, {}),
    k = w.t / 2,
    /* how much shorter (or, below 0, longer) both sides are at the end p; r points away from p */
    trim = (p, r) => {
      const o = all
        .filter((q) => q.id !== w.id)
        .flatMap((q) => {
          const a = { x: q.ax, y: q.ay },
            b = { x: q.bx, y: q.by };
          return [
            ...(near(p, a) ? [[degrees(b.x - a.x, b.y - a.y), q.t / 2]] : []),
            ...(near(p, b) ? [[degrees(a.x - b.x, a.y - b.y), q.t / 2]] : []),
          ];
        })
        .map(([d, t]) => [norm(d - r), t])
        .filter(([d]) => d > 1 && d < 359)
        .sort((a, b) => a[0] - b[0]);
      if (!o.length) return [0, 0];
      const cut = (d, t) => {
        const s = sind(d);
        /* almost straight on: walls of different thickness just touch */
        if (Math.abs(s) < 0.02 || (Math.abs(d - 180) < 15 && Math.abs(k - t) > 0.01)) return 0;
        const v = (k * cosd(d) + t) / s;
        /* very sharp corners would grow a spike */
        return v < -4 * Math.max(k, t) ? -k : Math.min(v, f.len * 0.9);
      };
      return [cut(...o[0]), cut(360 - o.at(-1)[0], o.at(-1)[1])];
    },
    a = trim(f.a, f.rot),
    b = trim(f.b, norm(f.rot + 180));
  return [at(f, a[1], -k), at(f, f.len - b[0], -k), at(f, f.len - b[1], k), at(f, a[0], k)];
}
/* Ends of inner walls that are at the same corner as p */
export const endsAt = (walls, p, but) =>
  walls
    .filter((w) => w.id !== but)
    .flatMap((w) =>
      ['a', 'b']
        .filter((e) => near(p, { x: w[e + 'x'], y: w[e + 'y'] }))
        .map((e) => ({ w, e, o: e === 'a' ? 'b' : 'a' })),
    );
/* Closes small gaps between inner walls: ends that nearly meet become one corner, and an end that
   nearly reaches the side of another wall runs up to it. ids: the walls that may move. */
export function joinWalls(walls, ids, m = 6) {
  const end = (w, e) => ({ x: w[e + 'x'], y: w[e + 'y'] }),
    put = (w, e, q) => {
      w[e + 'x'] = q.x;
      w[e + 'y'] = q.y;
    };
  for (const w of walls.filter((w) => ids.includes(w.id)))
    for (const e of ['a', 'b']) {
      const p = end(w, e),
        z = end(w, e === 'a' ? 'b' : 'a'),
        L = Math.hypot(p.x - z.x, p.y - z.y);
      if (endsAt(walls, p, w.id).length || L < 2 * m) continue;
      const u = [(p.x - z.x) / L, (p.y - z.y) / L];
      let best = null,
        bd = m;
      for (const o of walls) {
        if (o.id === w.id) continue;
        for (const s of ['a', 'b']) {
          const q = end(o, s),
            d = Math.hypot(q.x - p.x, q.y - p.y);
          if (d < bd) {
            bd = d;
            best = { o, s, q };
          }
        }
      }
      if (best) {
        const { o, s, q } = best,
          y = end(o, s === 'a' ? 'b' : 'a'),
          l = Math.hypot(q.x - y.x, q.y - y.y),
          c = meet(p, u, q, [(q.x - y.x) / l, (q.y - y.y) / l]);
        /* both walls keep their direction when their lines cross close by */
        if (c && Math.hypot(c.x - q.x, c.y - q.y) < 2 * m && !endsAt(walls, q, o.id).length) {
          put(o, s, c);
          put(w, e, c);
        } else put(w, e, q);
        continue;
      }
      for (const o of walls) {
        if (o.id === w.id) continue;
        const f = face(end(o, 'a'), end(o, 'b'), {}),
          v = u[0] * f.n[0] + u[1] * f.n[1];
        if (Math.abs(v) < 0.3) continue;
        const side = off(f, z.x, z.y) > 0 ? 1 : -1,
          t = (side * (o.t / 2) - off(f, p.x, p.y)) / v,
          q = { x: p.x + u[0] * t, y: p.y + u[1] * t },
          s = along(f, q.x, q.y);
        if (Math.abs(t) < m && s > 0 && s < f.len) {
          put(w, e, q);
          break;
        }
      }
    }
}
/* Ends of other walls that stand against the side of this one */
export function teesOn(walls, id) {
  const w = walls.find((q) => q.id === id),
    f = face({ x: w.ax, y: w.ay }, { x: w.bx, y: w.by }, {});
  return walls
    .filter((o) => o.id !== id)
    .flatMap((o) =>
      ['a', 'b']
        .filter((e) => {
          const s = along(f, o[e + 'x'], o[e + 'y']);
          return (
            s > 0.6 &&
            s < f.len - 0.6 &&
            Math.abs(Math.abs(off(f, o[e + 'x'], o[e + 'y'])) - w.t / 2) < 0.6
          );
        })
        .map((e) => ({ w: o, e, o: e === 'a' ? 'b' : 'a' })),
    );
}
/* Moves an inner wall sideways by v. Walls that meet it get longer or shorter and stay connected. */
export function pushWall(walls, id, v) {
  const w = walls.find((q) => q.id === id),
    f = face({ x: w.ax, y: w.ay }, { x: w.bx, y: w.by }, {});
  for (const { w: o, e, o: s } of teesOn(walls, id)) {
    const p = { x: o[e + 'x'], y: o[e + 'y'] },
      l = Math.hypot(p.x - o[s + 'x'], p.y - o[s + 'y']),
      q = meet({ x: p.x + f.n[0] * v, y: p.y + f.n[1] * v }, f.u, p, [
        (p.x - o[s + 'x']) / l,
        (p.y - o[s + 'y']) / l,
      ]);
    if (!q) continue;
    o[e + 'x'] = q.x;
    o[e + 'y'] = q.y;
  }
  for (const e of ['a', 'b']) {
    const p = f[e],
      to = { x: p.x + f.n[0] * v, y: p.y + f.n[1] * v },
      j = endsAt(walls, p, id),
      { w: o, o: s } = j[0] || {},
      l = o && Math.hypot(p.x - o[s + 'x'], p.y - o[s + 'y']),
      c = o && meet(to, f.u, p, [(p.x - o[s + 'x']) / l, (p.y - o[s + 'y']) / l]),
      q = c && Math.hypot(c.x - to.x, c.y - to.y) <= 3 * Math.abs(v) + 0.01 ? c : to;
    for (const n of [{ w, e }, ...j]) {
      n.w[n.e + 'x'] = q.x;
      n.w[n.e + 'y'] = q.y;
    }
  }
}
/* Gives an inner wall a new length. Its start stays; everything connected to its end moves along. */
export function stretchWall(walls, id, len) {
  const w = walls.find((q) => q.id === id),
    l = Math.hypot(w.bx - w.ax, w.by - w.ay),
    dx = ((w.bx - w.ax) * (len - l)) / l,
    dy = ((w.by - w.ay) * (len - l)) / l,
    first = endsAt(walls, { x: w.bx, y: w.by }, id),
    go = new Set(first.map((q) => q.w));
  for (const q of go)
    for (const e of ['a', 'b'])
      for (const n of endsAt(walls, { x: q[e + 'x'], y: q[e + 'y'] }, id)) go.add(n.w);
  /* walls that lead back to the start cannot move as a whole: only the corner does */
  const loop = endsAt(walls, { x: w.ax, y: w.ay }, id).some((q) => go.has(q.w)),
    move = loop
      ? first.map((q) => [q.w, q.e])
      : [...go].flatMap((q) => [
          [q, 'a'],
          [q, 'b'],
        ]);
  for (const [q, e] of [...move, [w, 'b']]) {
    q[e + 'x'] += dx;
    q[e + 'y'] += dy;
  }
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
/* The room does not end in a wall here. An open side of it is no wall, and the outline that belongs to
   drawn walls has none of its own: those walls are asked themselves. */
export function noRoomWall(R, x, y, m = 0) {
  if (R.free || inRoom(R, x, y, m)) return true;
  if (!R.pts) return false;
  const far = R.pts.map((a, i) => segDist(a, R.pts[(i + 1) % R.pts.length], x, y));
  return !!R.pts[far.indexOf(Math.min(...far))].open;
}
/* No wall stands between two points */
export const sees = (F, a, b) => !F.some((f) => !f.open && !(f.h < 60) && cross(a, b, f.a, f.b));
