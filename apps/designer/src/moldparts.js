/* The parts of a molding that lies along cabinets: its front and what goes around its ends. One part can
   be taken off, a point divides it into two pieces, and a line can go on from there.

   A piece is a molding with `from` or `to`, the points at its left and right end, or with `side`: 'as'
   or 'bs' is what goes around the left or the right end of the row, without the front. It follows its
   cabinets like any other molding, and `on` lists only the fronts it touches. A point on a front is
   { k, f }: the key of the front and how far along it (0 to 1), so it stays on its cabinet. A point on a
   side is { t }: the inches behind the front. Two pieces that touch have the same point. `line` is on a
   piece that the user drew: it stays with the molding whose end it touches, and the corner is mitered.
   Inches; pure functions: no DOM and no app state, so they can be tested on their own. */
import { cosd, sameRot, sind, toWorld } from './geometry.js';
import { MOLDS, cutTo, isMold } from './moldings.js';

/* The shortest pieces that a point leaves on a front and on a side */
const LEAST = 3,
  SHORT = 1;
const deg = (a) => ((a % 360) + 360) % 360;
/* From -180 to 180; above 0 the next one turns towards this one, as in an inside corner */
const turn = (a, b) => ((b - a + 540) % 360) - 180;
const dot = (p, q, rot) => (p[0] - q[0]) * cosd(rot) + (p[1] - q[1]) * sind(rot);
const lying = (m) => isMold(m) && !!MOLDS[m.code] && !MOLDS[m.code].up;
const atOf = (m) => MOLDS[m.code]?.at ?? 0;
const slotOf = (m) => MOLDS[m.code]?.slot;
/* A list of what is set, or undefined when nothing is */
const tidy = (o) => {
  const a = Object.entries(o).filter(([, v]) => v !== undefined);
  return a.length ? Object.fromEntries(a) : undefined;
};
const without = (o, ...keys) =>
  tidy(Object.fromEntries(Object.entries(o || {}).filter(([k]) => !keys.includes(k))) || {});

/* One of several pieces of a molding, or only what goes around an end */
export const isPiece = (m) => !!(m.from || m.to || m.side) && !MOLDS[m.code]?.up;

/* ----- Which part is it ----- */
/* 'f' is the front, 'l' and 'r' are the pieces around its ends */
export const legsOf = (i) =>
  MOLDS[i.code]?.up ? ['f'] : ['f', ...(i.rl ? ['l'] : []), ...(i.rr ? ['r'] : [])];
/* The part at (x, y), measured from the middle of the molding, and where on it: s is measured along the
   front from its middle, or on a side from the front of the cabinet backwards */
export function legAt(i, x, y) {
  const w = i.w / 2,
    d = i.d / 2,
    to = (v, a, b) => Math.max(a, Math.min(b, v)),
    off = {
      f: Math.hypot(x - to(x, -w - (i.rl ? d : 0), w + (i.rr ? d : 0)), y),
      l: Math.hypot(x + w + d, y - to(y, -d - i.rl, 0)),
      r: Math.hypot(x - w - d, y - to(y, -d - i.rr, 0)),
    },
    leg = legsOf(i).reduce((a, b) => (off[b] < off[a] - 1e-9 ? b : a));
  return {
    leg,
    s: leg === 'f' ? to(x, -w, w) : to(-d - y, 0, i['r' + leg]) - atOf(i),
  };
}
/* The outline of a part from above, in the measures of the molding, m inches wider all around */
export function legBox(i, leg, m = 0) {
  const w = i.w / 2,
    d = i.d / 2;
  const [x0, y0, x1, y1] =
    leg === 'l'
      ? [-w - i.d, -d - i.rl, -w, d]
      : leg === 'r'
        ? [w, -d - i.rr, w + i.d, d]
        : [-w, -d, w, d];
  return [
    [x0 - m, y0 - m],
    [x1 + m, y0 - m],
    [x1 + m, y1 + m],
    [x0 - m, y1 + m],
  ];
}

/* ----- Points on a row of cabinets ----- */
const startOf = (r, e) => dot(e.a, r.a, r.rot);
/* The point s inches from the left end of row r. Between two cabinets it is the end of the left one. */
export function anchorAt(r, s) {
  const e = r.edges.find((q) => s <= startOf(r, q) + q.len + 0.02) ?? r.edges.at(-1),
    f = (s - startOf(r, e)) / e.len;
  return { k: e.key, f: Math.abs(f - Math.round(f)) * e.len < 0.02 ? Math.round(f) : f };
}
const spotOf = (r, p) => {
  const e = r.edges.find((q) => q.key === p.k);
  return startOf(r, e) + p.f * e.len;
};
/* The nearest of these places, or else the nearest half inch from `zero` */
export function snapTo(s, places, tol, zero = 0) {
  const q = places.toSorted((a, b) => Math.abs(a - s) - Math.abs(b - s))[0];
  return q !== undefined && Math.abs(q - s) <= tol ? q : zero + Math.round((s - zero) * 2) / 2;
}
/* From where to where a piece at the front goes along row r. all: the molding along the whole row */
function span(r, all, m) {
  const mid = dot([all.x, all.y], toWorld({ x: r.a[0], y: r.a[1], rot: r.rot }, 0, 0), r.rot);
  return [m.from ? spotOf(r, m.from) : mid - all.w / 2, m.to ? spotOf(r, m.to) : mid + all.w / 2];
}
/* Where the piece m is on row r, before what the user changed by dragging; null when there is no room */
export function pieceAt(r, all, m) {
  const at = atOf(m),
    base = { ...all, from: m.from, to: m.to, side: m.side };
  if (m.side) {
    const right = m.side === 'bs',
      open = right ? all.rr : all.rl,
      [near, end] = right ? [m.from, m.to] : [m.to, m.from],
      t0 = near?.t ?? -at,
      t1 = Math.min(end?.t ?? Infinity, open - at);
    if (!open || t1 - t0 < 0.5) return null;
    const o = at + all.d / 2,
      p = { x: right ? r.b[0] : r.a[0], y: right ? r.b[1] : r.a[1], rot: r.rot },
      [x, y] = toWorld(p, right ? o : -o, -(t0 + t1) / 2);
    return {
      ...base,
      on: [right ? r.keys.at(-1) : r.keys[0]],
      x,
      y,
      w: t1 - t0,
      rot: deg(r.rot + (right ? -90 : 90)),
      tl: 0,
      tr: 0,
      rl: 0,
      rr: 0,
    };
  }
  const [s0, s1] = span(r, all, m),
    mid = dot([all.x, all.y], r.a, r.rot),
    by = (s0 + s1) / 2 - mid;
  if (s1 - s0 < 0.5) return null;
  const touched = r.edges.filter((e) => {
    const a = startOf(r, e);
    return Math.min(m.to ? s1 : Infinity, a + e.len) - Math.max(m.from ? s0 : -Infinity, a) > 0.02;
  });
  return {
    ...base,
    on: (touched.length ? touched : [r.edges.at(-1)]).map((e) => e.key),
    w: s1 - s0,
    x: all.x + cosd(r.rot) * by,
    y: all.y + sind(r.rot) * by,
    ...(m.from && { tl: 0, rl: 0 }),
    ...(m.to && { tr: 0, rr: 0 }),
  };
}
/* The row that m runs along: the one with most of its fronts */
export function rowOf(m, runs) {
  let best = null,
    n = 0;
  for (const r of runs) {
    const k = r.keys.filter((q) => m.on?.includes(q)).length;
    if (k > n) {
      n = k;
      best = r;
    }
  }
  return best;
}

/* ----- Keeping the pieces on their cabinets ----- */
/* The pieces at the front of one row, from left to right. Two that both go on until they meet become one;
   where only one of them does, it stops at its own cabinets: what was taken off there stays away. */
function lineUp(r, list) {
  const range = (m) => {
    const E = r.edges.filter((e) => m.on.includes(e.key));
    return [startOf(r, E[0]), startOf(r, E.at(-1)) + E.at(-1).len];
  };
  for (const q of list) {
    const { m } = q,
      [a, b] = range(m);
    q.a = m.from ? spotOf(r, m.from) : a;
    q.b = m.to ? spotOf(r, m.to) : b;
    /* its cabinets changed places */
    if (q.b - q.a < 0.5) {
      [q.a, q.b] = [a, b];
      if (m.from) m.from = anchorAt(r, a);
      if (m.to) m.to = anchorAt(r, b);
    }
  }
  const out = [];
  for (const q of list.toSorted((p, o) => p.a + p.b - o.a - o.b)) {
    const p = out.at(-1);
    if (!p) {
      out.push(q);
      continue;
    }
    if (!p.m.to && !q.m.from && p.m.code === q.m.code && p.m.color === q.m.color) {
      p.m.to = q.m.to;
      p.m.cut = tidy({ ...without(p.m.cut, 'r', 'rr'), ...without(q.m.cut, 'l', 'rl') });
      p.b = Math.max(p.b, q.b);
      continue;
    }
    if (!p.m.to) p.m.to = anchorAt(r, p.b);
    q.a = Math.max(q.a, p.b);
    if (q.b - q.a < 0.5) continue;
    if (!q.m.from || q.a > spotOf(r, q.m.from) + 0.02) q.m.from = anchorAt(r, q.a);
    out.push(q);
  }
  return out;
}
/* Keeps pieces on their cabinets, like follow() in moldings.js, which leaves alone what is in `done`
   afterwards. Rows without pieces are not touched. */
export function followPieces(items, find, place, copy, done) {
  const all = items.filter((m) => lying(m) && m.on);
  if (!all.some(isPiece)) return items;
  const found = new Map(),
    runs = (slot) => found.get(slot) ?? found.set(slot, find(slot)).get(slot),
    rows = all.map((m) => {
      const R = runs(slotOf(m)),
        best = rowOf(m, R);
      return {
        m,
        best,
        R: m.side
          ? [best]
          : R.filter((r) => r.row === best?.row && r.keys.some((k) => m.on.includes(k))).toSorted(
              (p, q) => dot(p.a, q.a, best.rot),
            ),
      };
    }),
    busy = new Set(rows.filter((q) => isPiece(q.m) && q.best).flatMap((q) => q.R)),
    groups = new Map(),
    gone = new Set(),
    more = [];
  for (const { m, best, R } of rows) {
    if (!isPiece(m) && !R.some((r) => busy.has(r))) continue;
    done.add(m);
    if (!best) {
      gone.add(m);
      continue;
    }
    const { from, to, cut } = m;
    R.forEach((r, n) => {
      const q = r === best ? m : copy(m);
      if (q !== m) {
        more.push(q);
        done.add(q);
      }
      if (!m.side) {
        const first = n === 0,
          last = n === R.length - 1,
          /* a point whose cabinet is gone is now at the end of the row */
          keep = (p, s) => (r.keys.includes(p.k) ? p : anchorAt(r, s));
        q.from = from && first ? keep(from, 0) : undefined;
        q.to = to && last ? keep(to, r.len) : undefined;
        q.cut = without(cut, ...(first ? [] : ['l', 'rl']), ...(last ? [] : ['r', 'rr']));
      }
      groups.set(r, [...(groups.get(r) || []), { m: q }]);
    });
  }
  for (const [r, list] of groups) {
    const fronts = lineUp(
        r,
        list.filter((q) => !q.m.side),
      ),
      stay = new Set(fronts.map((q) => q.m));
    /* what still goes around an end together with the front */
    const around = (right) => {
      const m = (right ? fronts.at(-1) : fronts[0])?.m;
      if (!m || (right ? m.to : m.from) || m.cut?.[right ? 'r' : 'l']) return 0;
      const n = place(m.code, r)[right ? 'rr' : 'rl'];
      return n && (m.cut?.[right ? 'rr' : 'rl'] ?? n);
    };
    for (const { m } of list) {
      if (!m.side) continue;
      const right = m.side === 'bs';
      if (((right ? m.from : m.to)?.t ?? -atOf(m)) + atOf(m) > around(right) - 0.1) stay.add(m);
    }
    for (const { m } of list) {
      const at = stay.has(m) && pieceAt(r, place(m.code, r), m);
      if (at) Object.assign(m, cutTo(at, m.cut));
      else gone.add(m);
    }
  }
  return [...items, ...more].filter((m) => !gone.has(m));
}
/* The automatic button is on again: what was taken off a molding of this kind comes back. The pieces of one
   row become one molding, or go away when the automatic one is the same (code). */
export function whole(items, slot, runs, code) {
  const rows = new Map(),
    gone = new Set();
  for (const m of items) {
    if (!lying(m) || !m.on || slotOf(m) !== slot) continue;
    if (isPiece(m)) {
      const r = rowOf(m, runs);
      rows.set(r, [...(rows.get(r) || []), m]);
    } else if (m.cut?.rl === 0 || m.cut?.rr === 0)
      m.cut = tidy({ ...m.cut, rl: m.cut.rl || undefined, rr: m.cut.rr || undefined });
  }
  for (const list of rows.values()) {
    const plain = list.every((m) => m.code === code && !m.color);
    list.forEach((m, n) => {
      if (plain || n) gone.add(m);
      else for (const k of ['from', 'to', 'side', 'cut']) delete m[k];
    });
  }
  return items.filter((m) => !gone.has(m));
}
/* The same piece on copied cabinets. newId(id): the id of the copy, if there is one */
export function rename(m, newId) {
  const key = (k) => {
      const at = k.lastIndexOf(':'),
        id = newId(k.slice(0, at));
      return id && id + k.slice(at);
    },
    n = { ...m, on: m.on.map(key).filter(Boolean) };
  /* a point on a cabinet that is not copied becomes the end of the row */
  for (const k of ['from', 'to']) if (n[k]?.k) n[k] = { ...n[k], k: key(n[k].k) ?? '' };
  return n;
}

/* ----- What the user does ----- */
/* What goes around an end of molding i, from a to b inches behind its back, as a piece that follows
   nothing */
function aside(i, right, a, b) {
  const [x, y] = toWorld(
    i,
    (right ? 1 : -1) * (i.w / 2 + i.d / 2),
    -i.d / 2 - (Math.max(0, a) + b) / 2,
  );
  return {
    ...i,
    x,
    y,
    w: b - Math.max(0, a),
    rot: deg(i.rot + (right ? -90 : 90)),
    tl: 0,
    tr: 0,
    rl: 0,
    rr: 0,
  };
}
/* The side piece of molding i from t inches behind the front to where it ends now; without t all of it */
function sideOf(i, right, t) {
  const n = i[right ? 'rr' : 'rl'],
    at = atOf(i);
  if (!i.on) return aside(i, right, t === undefined ? 0 : t + at, n);
  const near = t === undefined ? undefined : { t },
    end = i.cut?.[right ? 'rr' : 'rl'] === undefined ? undefined : { t: n - at },
    m = {
      ...aside(i, right, t === undefined ? 0 : t + at, n),
      side: right ? 'bs' : 'as',
      from: right ? near : end,
      to: right ? end : near,
    };
  delete m.cut;
  return m;
}
/* Molding i without one of its parts: what is left, as a list. copy(m) gives a piece its own id. */
export function takeLeg(i, leg, copy) {
  if (leg !== 'f')
    return [
      i.on ? { ...i, ['r' + leg]: 0, cut: { ...i.cut, ['r' + leg]: 0 } } : { ...i, ['r' + leg]: 0 },
    ];
  return [
    ...(i.rl && !i.side ? [copy(sideOf(i, false))] : []),
    ...(i.rr && !i.side ? [copy(sideOf(i, true))] : []),
  ];
}
/* Divides molding i at s (see legAt) into two pieces: the first keeps its id. r: its row of cabinets, or
   null when it follows none. null: there is no room for a point. */
export function addPoint(i, leg, s, r, copy) {
  if (leg !== 'f') {
    const k = 'r' + leg,
      right = leg === 'r',
      at = atOf(i),
      n = s + at < SHORT ? 0 : s + at;
    if (i[k] - n < SHORT) return null;
    const rest = copy(sideOf(i, right, n ? s : undefined));
    return [{ ...i, [k]: n, ...(i.on && { cut: { ...i.cut, [k]: n } }) }, rest];
  }
  if (i.w / 2 - Math.abs(s) < LEAST) return null;
  const a = { ...i },
    b = copy(i),
    size = (m, w, by) => {
      [m.x, m.y] = toWorld(i, by, 0);
      m.w = w;
    };
  size(a, s + i.w / 2, (s - i.w / 2) / 2);
  size(b, i.w / 2 - s, (s + i.w / 2) / 2);
  if (i.on && r) {
    /* the place of a point of this molding on its row or its side */
    const right = i.side === 'bs',
      point = (x) => {
        const p = toWorld(i, x, -i.d / 2);
        return i.side
          ? { t: -dot(p, right ? r.b : r.a, r.rot + 90) }
          : anchorAt(r, dot(p, r.a, r.rot));
      },
      { l = 0, r: over = 0 } = i.cut || {};
    a.to = b.from = point(s);
    a.cut = without(i.cut, 'r', 'rr');
    b.cut = without(i.cut, 'l', 'rl');
    /* a point beyond the cabinets: the end that was dragged there becomes one too */
    if (over > 0 && i.w / 2 - over - s < LEAST) {
      b.to = point(i.w / 2);
      b.cut = without(b.cut, 'r');
    }
    if (l > 0 && s + i.w / 2 - l < LEAST) {
      a.from = point(-i.w / 2);
      a.cut = without(a.cut, 'l');
    }
  }
  Object.assign(a, { rr: 0, tr: 0 });
  Object.assign(b, { rl: 0, tl: 0 });
  return [a, b];
}

/* ----- Lines that go on from a point ----- */
/* Prepares molding i for a line from s (see legAt): { list, m, end } are its pieces, the one that the line
   goes on from, and which end of it. Without a point when s is at an end. null: there is no room. */
export function bendAt(i, leg, s, r, copy) {
  if (leg !== 'f') {
    const right = leg === 'r',
      at = atOf(i),
      cut = addPoint(i, leg, -at, r, copy);
    if (!cut) return null;
    const [front, side] = cut,
      half = side.w / 2,
      x = Math.max(-half, Math.min(half, s + at - half)) * (right ? 1 : -1);
    if (s + at < SHORT) return { list: cut, m: front, end: leg };
    const b = bendAt(side, 'f', x, r, copy);
    return b && { ...b, list: [front, ...b.list] };
  }
  const end = s < 0 ? 'l' : 'r';
  if (i.w / 2 - Math.abs(s) < LEAST)
    return i['r' + end] ? bendAt(i, end, -atOf(i), r, copy) : { list: [i], m: i, end };
  const list = addPoint(i, 'f', s, r, copy);
  /* it faces the longer piece */
  return list && { list, m: list[s < 0 ? 1 : 0], end: s < 0 ? 'l' : 'r' };
}
/* The left and the right end of a molding, at its back */
export const moldEnds = (i) => [toWorld(i, -i.w / 2, -i.d / 2), toWorld(i, i.w / 2, -i.d / 2)];
/* A new piece from the end 'l' or 'r' of molding m to the point p: square to it or on in line with it,
   whichever is nearer to where p is. long(from, dir, length) can change its length. */
export function lineFrom(m, end, p, long = (_from, _dir, n) => n) {
  const right = end === 'r',
    from = moldEnds(m)[right ? 1 : 0],
    s = right ? 1 : -1,
    out = dot(p, from, m.rot) * s,
    fwd = dot(p, from, m.rot + 90),
    on = out > Math.abs(fwd),
    t = on ? 0 : fwd < 0 ? -90 : 90,
    rot = deg(m.rot + s * t),
    dir = [cosd(rot) * s, sind(rot) * s],
    w = Math.max(0, long(from, dir, on ? out : Math.abs(fwd)));
  return {
    x: from[0] + (dir[0] * w) / 2 - (sind(rot) * m.d) / 2,
    y: from[1] + (dir[1] * w) / 2 + (cosd(rot) * m.d) / 2,
    z: m.z,
    w,
    h: m.h,
    d: m.d,
    rot,
    tl: 0,
    tr: 0,
    rl: 0,
    rr: 0,
  };
}
/* The same piece with its face on the other side of its back */
export const turned = (i) => {
  const [x, y] = toWorld(i, 0, -i.d);
  return { ...i, x, y, rot: deg(i.rot + 180), tl: 0, tr: 0 };
};
/* The ends of all lying moldings: { m, k: 'l' or 'r', p } */
const endsOf = (items) =>
  items.filter(lying).flatMap((m) => {
    const [l, r] = moldEnds(m);
    return [...(m.rl ? [] : [{ m, k: 'l', p: l }]), ...(m.rr ? [] : [{ m, k: 'r', p: r }])];
  });
const touch = (a, b, tol) =>
  a.m !== b.m &&
  slotOf(a.m) === slotOf(b.m) &&
  Math.abs(a.m.z - b.m.z) < 0.1 &&
  Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) < tol;
/* Cuts the corner at an angle where a line, or a piece at a side, meets the end of one other molding */
export function meet(items) {
  const drawn = items.filter((m) => lying(m) && (m.line || m.side));
  if (!drawn.length) return items;
  for (const m of drawn) if (!m.on) m.tl = m.tr = 0;
  const mates = (E, e) => E.filter((q) => touch(e, q, 0.05));
  let E = endsOf(items);
  /* a line that faces the wrong way for the one piece that it still meets turns around */
  for (const m of drawn) {
    if (!m.line || m.on || m.rl || m.rr) continue;
    const near = E.filter((e) => e.m === m).map((e) => [e, mates(E, e)]),
      [one, ...others] = near.filter(([, a]) => a.length);
    if (!one || others.length || one[1].length > 1 || one[1][0].k !== one[0].k) continue;
    Object.assign(m, turned(m));
    E = endsOf(items);
  }
  for (const e of E) {
    const a = mates(E, e);
    if (e.k !== 'r' || a.length !== 1 || a[0].k !== 'l') continue;
    const [q] = a,
      t = turn(e.m.rot, q.m.rot);
    if (!drawn.includes(e.m) && !drawn.includes(q.m)) continue;
    if (Math.abs(t) > 1 && Math.abs(t) < 179) e.m.tr = q.m.tl = t;
  }
  return items;
}
/* Remembers which lines touch which moldings. Call the result after the moldings followed their
   cabinets, with what is left of them: the lines go along. */
export function carry(items) {
  const E = endsOf(items),
    lines = new Set(items.filter((m) => lying(m) && m.line && !m.on)),
    known = new Set(items.filter((m) => lying(m) && !lines.has(m))),
    steps = [];
  /* first those at a molding, then those at another line */
  for (let more = true; more;) {
    more = false;
    for (const m of lines) {
      if (known.has(m)) continue;
      const at = E.filter((e) => e.m === m)
        .flatMap((e) => E.filter((q) => touch(e, q, 0.05) && known.has(q.m)))
        .map((q) => ({ ...q, rot: q.m.rot }));
      if (!at.length) continue;
      steps.push([m, at]);
      known.add(m);
      more = true;
    }
  }
  return (left = items) => {
    for (const [m, at] of steps) {
      const e = at.find((q) => left.includes(q.m));
      if (!e || !left.includes(m)) continue;
      const now = moldEnds(e.m)[e.k === 'l' ? 0 : 1],
        by = turn(e.rot, e.m.rot);
      if (sameRot(by, 0) && Math.hypot(now[0] - e.p[0], now[1] - e.p[1]) < 1e-6) continue;
      const [x, y] = toWorld({ x: now[0], y: now[1], rot: by }, m.x - e.p[0], m.y - e.p[1]);
      Object.assign(m, { x, y, rot: deg(m.rot + by) });
    }
  };
}
