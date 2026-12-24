/* Reads a plan that a design program saved as PDF: every wall and cabinet is a drawn outline there, to
   scale, and every code is a text. Nothing is guessed from a picture, so it takes no AI and no time.
   Pure: no DOM, no pdf.js.

   A cabinet is found by its size: the outline next to a code that is as wide and as deep as the
   catalog says. That also gives the scale. Colours and layers are not used, because every user of a
   design program can change them. What is not found is reported, never dropped. */
import { markKey } from './planbuild.js';

const CORNER = new Set(['corner', 'cornersink', 'wallcorner', 'wallL', 'wallcornerglass']);
const APPLIANCES = [
  ['range', /RANGE(?!.?HOOD)|STOVE|COOKTOP/, 20, 32],
  ['dish', /^DISH|^DW\b/, 20, 27],
  ['fridge', /^REF|FRIDGE/, 23, 38],
  ['micro', /^(?:MW|MICRO|OTR)/, 10, 24],
  ['hood', /HOOD/, 10, 26],
];
const CEILING = 96,
  UPPER_Z = 54,
  BASE_H = 34.5,
  WINDOW_H = 42,
  MOST_WALL = 7.5; // inches: anything thicker is not a wall
const r2 = (v) => Math.round(v * 100) / 100,
  r8 = (v) => Math.round(v * 8) / 8;

/* ----- The outlines in a page ----- */
/* fn, args: the drawing steps of pdf.js, OPS: their names, base: from the PDF to the page.
   Returns [{ pts: [[x, y]] }] of everything that is drawn with straight lines and is closed. */
export function shapesOf({ fn, args, OPS, base }) {
  const drawn = new Set(
      ['stroke', 'closeStroke', 'fillStroke', 'eoFillStroke', 'closeFillStroke'].map((k) => OPS[k]),
    ),
    kept = [],
    out = [];
  let m = base;
  fn.forEach((op, k) => {
    const a = args[k];
    if (op === OPS.save) kept.push(m);
    else if (op === OPS.restore) m = kept.pop() ?? m;
    else if (op === OPS.transform)
      m = [
        m[0] * a[0] + m[2] * a[1],
        m[1] * a[0] + m[3] * a[1],
        m[0] * a[2] + m[2] * a[3],
        m[1] * a[2] + m[3] * a[3],
        m[0] * a[4] + m[2] * a[5] + m[4],
        m[1] * a[4] + m[3] * a[5] + m[5],
      ];
    else if (op === OPS.constructPath && drawn.has(a[0])) {
      const d = a[1]?.[0] ?? [];
      let pts = [],
        round = false;
      const end = () => {
        const p = pts.filter((q, n) => n === 0 || !near(q, pts[n - 1]));
        if (p.length > 3 && near(p[0], p.at(-1))) p.pop();
        else if (!pts.closed) p.length = 0;
        if (!round && p.length > 3 && p.length < 20) out.push({ pts: p });
        pts = [];
        round = false;
      };
      for (let i = 0; i < d.length;) {
        const step = d[i++];
        if (step === 4) {
          pts.closed = true;
          continue;
        }
        if (step === 0) end();
        const n = step === 2 ? 4 : step === 3 ? 2 : 0;
        if (n) round = true;
        i += n;
        pts.push([m[0] * d[i] + m[2] * d[i + 1] + m[4], m[1] * d[i] + m[3] * d[i + 1] + m[5]]);
        i += 2;
      }
      end();
    }
  });
  return out;
}
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05;

/* An outline with only level and upright sides, or null */
function measured({ pts }, scale = 1) {
  const p = pts.map((q) => q.map((v) => v / scale)),
    x = p.map((q) => q[0]),
    y = p.map((q) => q[1]),
    b = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
  return { p, b, w: b[2] - b[0], h: b[3] - b[1] };
}
const holds = (b, [x, y], more = 0) =>
  x >= b[0] - more && x <= b[2] + more && y >= b[1] - more && y <= b[3] + more;
const away = (b, [x, y]) =>
  Math.hypot(Math.max(b[0] - x, x - b[2], 0), Math.max(b[1] - y, y - b[3], 0));
const middle = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];

/* ----- The codes in a text ----- */
const LIKE = /^[A-Z]{1,5}\d{1,6}[A-Z]{0,2}(?:-[A-Z0-9]+)*$/i;
/* { c: catalog entry or null, style, hand, label, swap: true when another code takes its place } */
function entry(t, { find, items = [] }) {
  const [c, style] = find(t);
  if (c) return { c, style, hand: null, label: t };
  /* B21-L: the hinges are on the left */
  const m = t.match(/^(.{2,}?)[- ]?([LR])$/i),
    [d, own] = m ? find(m[1]) : [];
  if (d) return { c: d, style: own, hand: m[2].toUpperCase(), label: t };
  /* Fillers have a code for each use in some catalogs. They are all cut on site from a board. */
  const w = t.match(/^(?:BF|VF|UF|TF|WF|F)(\d)(?:\d\d)?$/i)?.[1],
    f =
      w &&
      items
        .filter((i) => i.type === 'filler' && i.d < 1 && i.w === +w)
        .sort((p, q) => p.h - q.h)[0];
  return f ? { c: f, style: null, hand: null, label: t, swap: true } : null;
}
/* Codes that stand close together come as one text: "B21-RBF335", "VF335 VSD3621DD". A code that the
   catalog does not have is given back without an entry. */
export function codesIn(text, kit) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!/\d/.test(t) || t.length > 60) return [];
  const one = entry(t, kit);
  if (one) return [one];
  const words = t.split(' ');
  if (words.length > 1) return words.flatMap((w) => codesIn(w, kit));
  let best = [],
    most = 0;
  for (let k = t.length - 2; k > 1; k--) {
    const [left, rest] = [t.slice(0, k), t.slice(k)];
    if (!LIKE.test(left) || !/^[A-Z]/i.test(rest)) continue;
    const all = [entry(left, kit) ?? { c: null, label: left }, ...codesIn(rest, kit)],
      known = all.filter((q) => q.c).length;
    if (all.length > 1 && known > most) [best, most] = [all, known];
  }
  if (best.length) return best;
  return LIKE.test(t) ? [{ c: null, label: t }] : [];
}

/* How many points of the page are an inch, or null */
function scaleOf(shapes, codes) {
  const all = codes.flatMap(({ c, at }) =>
    (c ? shapes : [])
      .filter(({ b, w, h }) => holds(b, at, Math.max(w, h) * 0.3))
      .flatMap(({ w, h }) =>
        [
          [w, h],
          [h, w],
        ].flatMap(([a, b]) => {
          const [p, q] = [a / c.w, b / c.d];
          return c.w > 8 && c.d > 8 && Math.abs(p / q - 1) < 0.02 ? [Math.sqrt(p * q)] : [];
        }),
      ),
  );
  const alike = (v) => all.filter((q) => Math.abs(q / v - 1) < 0.01),
    best = all.reduce((a, v) => (alike(v).length > a.length ? alike(v) : a), []);
  return best.length < 3 ? null : best.sort((a, b) => a - b)[best.length >> 1];
}

/* ----- Which way it faces: 0 down, 90 left, 180 up, 270 right ----- */
function facing({ p, b, w, h }, c, turn) {
  if (CORNER.has(c.type)) {
    /* an L or a cut corner: the inside of the room is where a piece is missing */
    const inside = ([x, y]) => {
        let odd = false;
        p.forEach(([x1, y1], k) => {
          const [x2, y2] = p[(k + 1) % p.length];
          if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) odd = !odd;
        });
        return odd;
      },
      open = [
        [0.92, 0.92, 0],
        [0.08, 0.92, 90],
        [0.08, 0.08, 180],
        [0.92, 0.08, 270],
      ].find(([x, y]) => !inside([b[0] + w * x, b[1] + h * y]));
    return open ? open[2] : turn;
  }
  /* the front has marks where the doors end */
  const e = 0.15,
    marks = [
      [0, ([x, y]) => Math.abs(y - b[3]) < e && x > b[0] + e && x < b[2] - e],
      [90, ([x, y]) => Math.abs(x - b[0]) < e && y > b[1] + e && y < b[3] - e],
      [180, ([x, y]) => Math.abs(y - b[1]) < e && x > b[0] + e && x < b[2] - e],
      [270, ([x, y]) => Math.abs(x - b[2]) < e && y > b[1] + e && y < b[3] - e],
    ]
      .map(([rot, on]) => [rot, p.filter(on).length])
      .sort((x, y) => y[1] - x[1]);
  return marks[0][1] && marks[0][1] > marks[1][1] ? marks[0][0] : turn;
}
const sizeAs = ({ w, h }, rot) => (rot % 180 ? [h, w] : [w, h]);

/* Whether an outline can be this cabinet, and what was cut on site */
function fits(c, [w, d]) {
  if (c.type === 'backpanel')
    return d < 0.7 && w > 6 && w <= c.w + 0.5 ? { w: r2(w), d: c.d } : null;
  if (c.type === 'filler')
    return w <= c.w + 0.3 && w > 0.2 && d > 10 && d < 26 ? { w: r2(w), d: r2(d) } : null;
  return Math.abs(w - c.w) < 0.7 && Math.abs(d - c.d) < 0.7 ? {} : null;
}
/* The centre of something of this size with its back where the back of the outline is */
function centre({ b }, rot, d) {
  const [x, y] = middle(b);
  return {
    0: [x, b[1] + d / 2],
    90: [b[2] - d / 2, y],
    180: [x, b[3] - d / 2],
    270: [b[0] + d / 2, y],
  }[rot];
}

/* ----- The walls and what is in them ----- */
function wallsOf(shapes, used) {
  const bars = shapes.filter(
      (s) =>
        s.p.length === 4 &&
        !used.has(s) &&
        Math.min(s.w, s.h) > 3 &&
        Math.min(s.w, s.h) < MOST_WALL &&
        Math.max(s.w, s.h) > 10 &&
        ![...used].some((u) => holds(u.b, middle(s.b))),
    ),
    level = (s) => s.w > s.h,
    /* a window is drawn over its wall, a little thicker than it */
    over = (s) =>
      bars.find(
        (q) =>
          q !== s &&
          level(q) === level(s) &&
          holds(q.b, middle(s.b)) &&
          Math.max(q.w, q.h) > Math.max(s.w, s.h) + 1 &&
          Math.min(q.w, q.h) < Math.min(s.w, s.h) + 0.1,
      );
  const windows = bars.flatMap((s) => {
      const q = over(s);
      return q ? [{ s, q }] : [];
    }),
    in_ = new Set(windows.map((v) => v.s)),
    walls = bars
      .filter((s) => !in_.has(s))
      .map((s) => {
        const [x, y] = middle(s.b);
        return {
          s,
          level: level(s),
          t: r8(Math.min(s.w, s.h)),
          a: level(s) ? [s.b[0], y] : [x, s.b[1]],
          b: level(s) ? [s.b[2], y] : [x, s.b[3]],
        };
      });
  /* walls that meet in a corner share its point */
  for (const l of walls.filter((w) => w.level))
    for (const u of walls.filter((w) => !w.level)) {
      const at = [u.a[0], l.a[1]],
        [p, q] = [l, u].map((w) =>
          ['a', 'b'].find((k) => Math.hypot(w[k][0] - at[0], w[k][1] - at[1]) < w.t + 0.5),
        );
      if (p && (q || (at[1] > u.a[1] && at[1] < u.b[1]))) l[p] = [...at];
      if (q && (p || (at[0] > l.a[0] && at[0] < l.b[0]))) u[q] = [...at];
    }
  return { walls, windows: windows.map((v) => ({ ...v, wall: walls.find((w) => w.s === v.q) })) };
}

/* page: { shapes: from shapesOf(), texts: [{ text, at: [x, y] of its middle, turn: degrees }] }.
   Returns what buildLines() makes a kitchen from, in inches, or null when this is not such a plan. */
export function planFromLines({ shapes, texts }, kit) {
  const raw = shapes.map((s) => measured(s)),
    codes = texts.flatMap((t) => codesIn(t.text, kit).map((q) => ({ ...q, ...t }))),
    scale = scaleOf(raw, codes);
  if (!scale) return null;
  const seen = new Set(),
    all = shapes
      .map((s) => measured(s, scale))
      .filter((s) => {
        /* some programs draw everything twice */
        const k = s.p.length + ':' + s.b.map((v) => v.toFixed(1)).join();
        return !seen.has(k) && seen.add(k);
      }),
    inch = (t) => ({ ...t, at: t.at.map((v) => v / scale), turn: ((t.turn % 360) + 360) % 360 });

  const used = new Set(),
    done = new Set(),
    items = [],
    list = codes.map(inch),
    pairs = list
      .filter((q) => q.c)
      .flatMap((q) =>
        all.flatMap((s) => {
          const far = away(s.b, q.at);
          if (far > 40) return [];
          const rot = facing(s, q.c, q.turn),
            /* a filler or panel has no marks, so its label tells which way it faces, or its shape */
            [turn, more] = [rot, (rot + 90) % 360]
              .map((r) => [r, fits(q.c, sizeAs(s, r))])
              .find((v) => v[1]) ?? [0, null];
          const [x, y] = middle(s.b);
          return more
            ? [{ q, s, rot: turn, more, far: far + 0.05 * Math.hypot(x - q.at[0], y - q.at[1]) }]
            : [];
        }),
      )
      .sort((a, b) => a.far - b.far);
  for (const { q, s, rot, more } of pairs) {
    if (used.has(s) || done.has(q)) continue;
    used.add(s);
    done.add(q);
    const [x, y] = centre(s, rot, more.d ?? q.c.d);
    items.push({
      kind: q.c.type,
      code: q.label,
      x,
      y,
      rot,
      hinge: q.hand,
      style: q.style,
      ...more,
    });
  }
  const { walls, windows } = wallsOf(all, used);
  if (!walls.length) return null;

  /* what looks like a code far from the drawing is something else, such as a number of the sheet */
  const close = (q) => [...used, ...walls.map((w) => w.s)].some((s) => away(s.b, q.at) < 40),
    lost = list
      .filter((q) => !done.has(q) && !APPLIANCES.some(([, like]) => like.test(q.text)) && close(q))
      .map((q) => q.label);
  for (const t of texts.map(inch)) {
    const name = t.text.trim().toUpperCase(),
      type = APPLIANCES.find(([, like]) => like.test(name));
    if (!type || codesIn(t.text, kit).some((q) => q.c)) continue;
    const [kind, , least, most] = type,
      s = all
        .filter((q) => {
          const [w, d] = sizeAs(q, t.turn);
          return !used.has(q) && w > 17 && w < 61 && d > least && d < most && away(q.b, t.at) < 12;
        })
        .sort((a, b) => away(a.b, t.at) - away(b.b, t.at) || b.w * b.h - a.w * a.h)[0];
    if (!s) {
      lost.push(t.text.trim());
      continue;
    }
    used.add(s);
    items.push({
      kind,
      code: '',
      label: t.text.trim(),
      rot: t.turn,
      shape: s,
      w: sizeAs(s, t.turn)[0],
    });
  }
  /* a molding in front of a wall cabinet goes around it, a few inches in front */
  const crown = items.some(
    (i) =>
      /^wall/.test(i.kind) &&
      all.some(({ b }) => {
        const front =
          { 0: b[3] - i.y, 90: i.x - b[0], 180: i.y - b[1], 270: b[2] - i.x }[i.rot] - 6;
        return front > 1.5 && front < 4 && holds(b, [i.x, i.y]);
      }),
  );
  return {
    items: items.map((i) => ({ use: true, ...i })),
    walls: walls.map(({ a, b, t }) => ({ a, b, t })),
    windows: windows.map(({ s, wall }) => ({
      use: true,
      kind: 'window',
      level: wall.level,
      at: wall.level ? [middle(s.b)[0], wall.a[1]] : [wall.a[0], middle(s.b)[1]],
      w: r8(Math.max(s.w, s.h)),
      t: wall.t,
    })),
    lost,
    crown,
  };
}

/* ----- The kitchen ----- */
/* A filler is a long board: next to a base cabinet it is cut to its height, next to a wall cabinet it
   hangs with it */
const cutHeight = (c, d) =>
  c.type !== 'filler' || c.d > 1 || c.h > 90 ? {} : d > 15 ? { h: BASE_H, z: 0 } : { z: UPPER_Z };
/* Like buildPlan() of planbuild.js, with the drawn walls in `drawn`.
   r: { lines: from planFromLines(), items: its items, openings: its windows, ceiling, ok } */
export function buildLines(r, kit) {
  const marks = [],
    { fmt } = kit,
    mark = (at, level, text) => {
      const m = { at, level, text };
      if (level === 'check' && r.ok?.[markKey(m)]) m.ok = true;
      marks.push(m);
    },
    out = { marks, lengths: [], items: [], notes: [], placed: {}, color: null, walls: [] },
    h = r.ceiling.value ?? CEILING;
  if (r.ceiling.value == null)
    mark('ceiling', 'check', `The height is not on this page. ${fmt(CEILING)} is used.`);
  for (const [k, text] of r.lines.lost.entries())
    mark(
      `doubt:${k}`,
      'check',
      `"${text}" is written, but no outline of its size is next to it. Add it yourself.`,
    );

  const got = r.items.flatMap((i, k) => {
    if (!i.use) return [];
    const ref = `item:${k}`,
      own = i.code ? codesIn(i.code, kit).find((q) => q.c) : null;
    if (i.code && !own) {
      mark(ref, 'ask', `${i.code} is not in the catalog. Type another code, or leave it out.`);
      return [];
    }
    if (own?.swap)
      mark(
        ref,
        'check',
        `${i.code} is not in the catalog. ${own.c.code} is used, cut to ${fmt(i.w ?? own.c.w)}.`,
      );
    if (own)
      return [
        {
          ref,
          c: own.c,
          x: i.x,
          y: i.y,
          rot: i.rot,
          style: own.style,
          over: {
            ...(i.w && own.c.type === i.kind ? { w: i.w, d: i.d, ...cutHeight(own.c, i.d) } : {}),
            ...((own.hand ?? i.hinge) ? { hinge: own.hand ?? i.hinge } : {}),
          },
        },
      ];
    const c = kit.appliances
      .filter((a) => a.type === i.kind)
      .reduce((a, b) => (Math.abs(b.w - i.w) < Math.abs(a.w - i.w) ? b : a));
    mark(ref, 'check', `${i.label}: ${c.name} is used. Check its size.`);
    const [x, y] = centre(i.shape, i.rot, c.d);
    return [{ ref, c, x, y, rot: i.rot, over: {} }];
  });
  const styles = new Set(got.map((p) => p.style).filter(Boolean));
  if (styles.size === 1) [out.color] = styles;
  else for (const p of got) if (p.style) p.over.color = p.style;
  if (!styles.size)
    mark('style', 'check', 'The cabinet color is not on the plan. Choose it in the app.');

  const high = got.filter((p) => /^wall/.test(p.c.type) && p.c.h >= 29).map((p) => p.c.h),
    top = high.length ? Math.min(h, UPPER_Z + Math.max(...high)) : 84;
  /* a microwave or hood hangs right below the cabinet over it */
  for (const p of got)
    if (p.c.type === 'micro' || p.c.type === 'hood') {
      const over = got.find(
        (q) => /^wall/.test(q.c.type) && Math.hypot(q.x - p.x, q.y - p.y) < 6 && q.c.h < 29,
      );
      if (over) p.z = top - over.c.h - p.c.h;
    }

  const holes = r.openings.flatMap((o, k) => {
    if (!o.use) return [];
    const c = kit.openings
        .filter((q) => q.type === o.kind)
        .reduce((a, b) => (Math.abs(b.w - o.w) < Math.abs(a.w - o.w) ? b : a)),
      /* it looks into the room from the side where the cabinets are */
      side = got.length
        ? got.reduce(
            (a, p) => {
              const v = o.level ? p.y - o.at[1] : p.x - o.at[0],
                far = Math.hypot(p.x - o.at[0], p.y - o.at[1]);
              return far < a.far ? { far, v } : a;
            },
            { far: Infinity, v: 1 },
          ).v
        : 1;
    /* what stands in the wall is an outline without a name */
    const isWindow = o.kind === 'window',
      high = isWindow ? WINDOW_H : c.h;
    mark(
      `open:${k}`,
      'check',
      `Is this a window or a door? Its height is not on this page. ${fmt(high)} is used.`,
    );
    return [
      {
        ref: `open:${k}`,
        c,
        x: o.at[0],
        y: o.at[1],
        rot: o.level ? (side > 0 ? 0 : 180) : side > 0 ? 270 : 90,
        over: { w: o.w, h: high, d: o.t, z: isWindow ? 80 - high : 0 },
      },
    ];
  });
  if (r.lines.crown)
    mark('crown', 'check', 'Crown molding is drawn on the wall cabinets, so it is turned on.');

  /* everything starts at the top left, with a floor around it all until the walls make a room */
  const W = r.lines.walls,
    x = [...W.flatMap((w) => [w.a[0], w.b[0]]), ...got.map((p) => p.x)],
    y = [...W.flatMap((w) => [w.a[1], w.b[1]]), ...got.map((p) => p.y)],
    [x0, y0] = [Math.min(...x), Math.min(...y)],
    [w, d] = [Math.max(...x) - x0, Math.max(...y) - y0].map((v) => Math.ceil(v + 30)),
    r4 = (v) => Math.round(v * 1e4) / 1e4;
  out.room = {
    w,
    d,
    h,
    top,
    free: true,
    pts: [
      [0, 0],
      [w, 0],
      [w, d],
      [0, d],
    ].map(([a, b]) => ({ x: a, y: b, open: true })),
  };
  out.drawn = W.map((q, k) => ({
    id: `plan${k + 1}`,
    ax: r4(q.a[0] - x0),
    ay: r4(q.a[1] - y0),
    bx: r4(q.b[0] - x0),
    by: r4(q.b[1] - y0),
    t: q.t,
    h: null,
  }));
  out.crown = r.lines.crown;
  for (const p of [...holes, ...got]) {
    out.items.push({
      ref: p.ref,
      c: p.c,
      x: r4(p.x - x0),
      y: r4(p.y - y0),
      rot: p.rot,
      z: p.z,
      over: p.over,
    });
    out.placed[p.ref] = { code: p.c.code, w: p.over.w ?? p.c.w, h: p.over.h ?? p.c.h };
  }
  return out;
}
