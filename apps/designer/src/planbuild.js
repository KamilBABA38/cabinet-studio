/* Makes a kitchen out of a checked plan reading (planread.js): the outline of the room, what stands on
   each wall, and a remark for everything that was not plainly written on the plan.
   Pure: no DOM and no app state. core.js passes the catalog and its own rules in as `kit`:

   { items, appliances, openings: catalog entries, find(code): [entry, door style] or [null, null],
     size(entry): the size it is drawn at, fmt(inches): text }

   A remark is { at, level, text, page?, fix?, ok? }. `at` says what it is about ('room', 'wall:0',
   'item:3'). Levels: 'ask' must be solved before the kitchen can be made, 'check' is a guess or a
   doubt that the user has to look at, 'info' only explains. */
import * as G from './geometry.js';
import { KINDS, OPENINGS, inches } from './planread.js';

const TYPES = {
  base: ['base', 'basefull'],
  wallcorner: ['wallcorner', 'wallL', 'wallcornerglass'],
  vanity: ['sink', 'vanitycombo'],
  vanitydrawer: ['drawerbase'],
};
const typesOf = (kind) => TYPES[kind] ?? [kind];
const CORNER = new Set(['corner', 'cornersink', 'wallcorner', 'wallL', 'wallcornerglass']);
const APPLIANCE = new Set(['range', 'dish', 'fridge', 'hood', 'micro']);
/* Widths and heights that are used, and always reported, when the plan does not give them */
const USUAL = {
  range: 30,
  dish: 24,
  fridge: 36,
  hood: 30,
  micro: 30,
  filler: 3,
  panel: 0.75,
  window: 36,
  door: 32,
  opening: 36,
};
const CEILING = 96,
  UPPER_Z = 54,
  WINDOW_H = 42,
  DOOR_H = 80,
  WINDOW_TOP = 80;
const FRONT = { down: 0, left: 90, up: 180, right: 270 };
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const r16 = (v) => Math.round(v * 16) / 16;
const sum = (a) => a.reduce((s, v) => s + v, 0);
const names = (w) => `${w.length > 1 ? 'walls' : 'wall'} ${w.map((q) => q.id).join(' + ')}`;
const same = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 0.01;

export function buildPlan(r, kit) {
  const marks = [],
    { fmt } = kit,
    mark = (at, level, text, more = {}) => {
      const m = { at, level, text, ...more };
      if (level === 'check' && r.ok?.[markKey(m)]) m.ok = true;
      marks.push(m);
    };
  /* Remarks about how a size was read. What the user typed needs none. */
  const read = (at, name, s) => {
    if (s.value == null || s.user) return s.value;
    const w = inches(s.written);
    if (w && Math.abs(w.in - s.value) > 0.07)
      mark(
        at,
        'check',
        w.bare && Math.abs(w.in * 12 - s.value) < 0.07
          ? `${name}: "${s.written}" is taken as ${w.in} feet.`
          : `${name}: "${s.written}" is written, but ${fmt(s.value)} was read.`,
      );
    else if (!s.sure)
      mark(
        at,
        'check',
        `${name}: hard to read. ${fmt(s.value)} was read${s.written ? ` from "${s.written}"` : ''}.`,
      );
    return s.value;
  };

  r.doubts.forEach((d, k) => mark(`doubt:${k}`, 'check', d.text, { page: d.page }));
  const h = read('ceiling', 'Ceiling', r.ceiling) ?? CEILING;
  if (r.ceiling.value == null)
    mark('ceiling', 'check', `No ceiling height was found. ${fmt(CEILING)} is used.`);

  const { room, pts, lengths } = outline(r, mark, read, fmt);
  const out = {
    marks,
    lengths,
    room: null,
    items: [],
    notes: [],
    placed: {},
    color: null,
    walls: [],
  };
  const picks = r.items.map((i, k) => {
    if (i.use) return pick(i, k, r, kit, mark, read);
    if (i.kind === 'other')
      mark(`item:${k}`, 'check', 'Not known, so it is left out. Choose what it is to add it.');
    return null;
  });
  const high = picks.filter((p) => p?.row === 'upper' && p.h >= 29 && p.c.type !== 'hood');
  if (!room) return out;

  room.h = h;
  room.top = high.length ? Math.min(h, UPPER_Z + Math.max(...high.map((p) => p.h))) : 84;
  out.room = room;
  const F = G.faces({ room, walls: [] }),
    faces = r.walls.map((w, k) => {
      const [a, b] = [pts[k], pts[(k + 1) % pts.length]];
      return F.find((f) => same(f.a, a) && same(f.b, b)) ?? null;
    });
  if (faces.includes(null)) {
    out.room = null;
    mark(
      'room',
      'ask',
      'These walls do not leave a room in front of them. Check the corner angles.',
    );
    return out;
  }

  out.walls = faces.map((f) => ({
    x: (f.a.x + f.b.x) / 2,
    y: (f.a.y + f.b.y) / 2,
    side: { 0: 'top', 90: 'right', 180: 'bottom', 270: 'left' }[Math.round(f.rot)] ?? 'angled',
  }));

  const holes = placeOpenings(r, kit, faces, mark, read);
  out.items.push(...holes.items);
  const add = (p, at) => {
    out.items.push({ ref: p.ref, c: p.c, ...at, z: p.z, over: p.over });
    out.placed[p.ref] = { code: p.c.code, w: p.w, h: p.h, s0: p.s0 };
  };

  /* What stands on each wall, in the order it was drawn. A corner cabinet belongs to the wall that
     starts in its corner. */
  const rows = r.walls.map(() => ({ floor: [], upper: [] }));
  const others = new Map(r.islands.map((q) => [q.id, []]));
  picks.forEach((p) => {
    if (!p) return;
    const k = r.walls.findIndex((w) => w.id === p.i.wall);
    if (k >= 0) rows[k][p.row].push(p);
    else if (others.has(p.i.wall)) others.get(p.i.wall).push(p);
    else mark(p.ref, 'ask', `It is not clear where this stands. Choose its wall, or leave it out.`);
  });
  const n = r.walls.length,
    before = (k) => (k ? k - 1 : r.closed ? n - 1 : -1);
  for (let k = 0; k < n; k++)
    for (const row of ['floor', 'upper']) {
      const p = rows[k][row].at(-1),
        next = k + 1 < n ? k + 1 : r.closed ? 0 : -1;
      if (!p || !CORNER.has(p.c.type) || next < 0 || p.moved) continue;
      const i = p.i;
      if (
        i.from.value != null
          ? i.from.value > lengths[k] / 2
          : i.place != null
            ? i.place > 0.5
            : rows[k][row].length > 1
      ) {
        rows[k][row].pop();
        rows[next][row].unshift(p);
        p.moved = true;
      }
    }

  /* The first cabinet on a wall starts beside what already fills the corner, which is only known
     after every wall was laid out once. */
  for (const last of [false, true])
    for (let k = 0; k < n; k++)
      for (const row of ['floor', 'upper'])
        layRow(
          { k, row, rows, holes: holes.spans[k], len: lengths[k], before: before(k), lengths },
          r,
          room.top,
          last ? mark : () => {},
          last ? read : () => {},
          fmt,
        );
  for (let k = 0; k < n; k++)
    for (const row of ['floor', 'upper']) {
      const list = rows[k][row],
        end = Math.max(0, ...list.map((p) => p.s0 + p.w));
      if (end > lengths[k] + 0.25)
        mark(
          `wall:${k}`,
          'check',
          `The ${row === 'floor' ? 'base' : 'wall'} cabinets need ${fmt(r16(end))}, but the wall is ${fmt(lengths[k])} long.`,
        );
      if (r.walls[k].open && list.length)
        mark(`wall:${k}`, 'check', 'There are cabinets here, but this side was read as open.');
      for (const p of list) {
        const f = faces[k],
          [x, y] = G.at(f, p.s0 + p.w / 2, p.d / 2);
        add(p, { x, y, rot: f.rot });
      }
    }
  r.islands.forEach((q, k) => placeIsland(q, k, others.get(q.id), room, mark, read, fmt, add));

  const styles = new Set(picks.filter((p) => p?.style).map((p) => p.style));
  if (styles.size === 1) [out.color] = styles;
  else for (const p of picks) if (p?.style) p.over.color = p.style;

  let line = 0;
  for (const q of r.notes)
    if (q.use)
      for (const t of wrap(q.text, 70))
        out.notes.push({ k: 'note', x: 0, y: room.d + 42 + 7 * line++, t, fs: 5 });
  return out;
}

export const markKey = (m) => `${m.at}|${m.text}`;

function wrap(text, most) {
  const out = [''];
  for (const w of text.split(' ')) {
    if (out.at(-1) && out.at(-1).length + w.length >= most) out.push('');
    out[out.length - 1] += (out.at(-1) ? ' ' : '') + w;
  }
  return out;
}

/* ----- The room ----- */
/* Works out the walls. Lengths that are missing follow from the others where that is possible.
   Otherwise they are measured from the drawing, and the user has to agree with them. */
function outline(r, mark, read, fmt) {
  const W = r.walls,
    n = W.length,
    len = W.map((w, k) => read(`wall:${k}`, 'Length', w.length)),
    none = { room: null, pts: null, lengths: len };
  W.forEach((w, k) => {
    if (!w.cornerSure && (r.closed || k < n - 1))
      mark(
        `wall:${k}`,
        'check',
        `The corner at its right end is hard to read. ${w.corner}° is used.`,
      );
  });
  if (r.closed) {
    const all = sum(W.map((w) => w.corner)),
      want = (n - 2) * 180;
    if (Math.abs(all - want) > 3) {
      mark(
        'room',
        'ask',
        `The corners add up to ${all}°, but a room with ${n} walls needs ${want}°. Correct a corner angle.`,
      );
      return none;
    }
  }
  const dir = [0];
  for (let k = 1; k < n; k++) dir[k] = dir[k - 1] + 180 - W[k - 1].corner;
  const u = dir.map((a) => [G.cosd(a), G.sind(a)]),
    turn = (a, b) => u[a][0] * u[b][1] - u[a][1] * u[b][0],
    known = W.flatMap((w, k) => (len[k] != null && w.drawn ? [len[k] / w.drawn] : [])).sort(
      (a, b) => a - b,
    ),
    scale = known[known.length >> 1];

  if (len.every((v) => v == null)) {
    mark(
      'room',
      'ask',
      'No length could be read. Type one length that you know, and the rest is measured from the drawing.',
    );
    return none;
  }
  const guess = (k) => {
    const v = scale && W[k].drawn ? Math.round(W[k].drawn * scale) : null;
    if (v >= 3) {
      len[k] = v;
      mark(`wall:${k}`, 'ask', `No length was found. From the drawing it is about ${fmt(v)}.`, {
        fix: { label: `Use ${fmt(v)}`, path: ['walls', k, 'length'], value: v },
      });
    } else mark(`wall:${k}`, 'ask', 'No length was found. Type it.');
    return v >= 3;
  };

  if (r.closed) {
    let open = W.map((_, k) => k).filter((k) => len[k] == null);
    const rank = (a) =>
      a.length < 2 ? a.length : a.some((k) => Math.abs(turn(a[0], k)) > 0.05) ? 2 : 1;
    let failed = false;
    while (open.length > rank(open)) {
      const spare = open.filter((k) => rank(open.filter((j) => j !== k)) === rank(open)),
        k = spare.find((j) => W[j].drawn) ?? spare[0];
      if (!guess(k)) failed = true;
      open = open.filter((j) => j !== k);
    }
    if (failed) return none;
    /* what the known walls leave between their end and their start */
    const gap = () => [0, 1].map((a) => -sum(W.map((_, k) => (len[k] ?? 0) * u[k][a])));
    let [x, y] = gap();
    if (open.length === 2) {
      const [a, b] = open,
        t = turn(a, b);
      len[a] = (x * u[b][1] - y * u[b][0]) / t;
      len[b] = (u[a][0] * y - u[a][1] * x) / t;
    } else if (open.length === 1) len[open[0]] = x * u[open[0]][0] + y * u[open[0]][1];
    for (const k of open) {
      if (!(len[k] >= 3)) {
        len[k] = null;
        mark(`wall:${k}`, 'ask', 'No length was found, and the other walls leave no room for it.');
        return none;
      }
      len[k] = r16(len[k]);
      mark(`wall:${k}`, 'check', `No length was found. The other walls make it ${fmt(len[k])}.`);
    }
    [x, y] = gap();
    const off = Math.hypot(x, y);
    if (off > 1e-6) {
      /* the walls that take up the difference: guessed ones first, then the ones read least surely */
      const rate = (k) => (open.includes(k) ? 0 : W[k].length.sure ? 2 : 1),
        by = W.map((_, k) => k).sort((a, b) => rate(a) - rate(b) || b - a),
        a = by[0],
        b = by.find((k) => Math.abs(turn(a, k)) > 0.3);
      if (b == null) return none;
      const t = turn(a, b),
        da = (x * u[b][1] - y * u[b][0]) / t,
        db = (u[a][0] * y - u[a][1] * x) / t,
        moved = [
          [a, da],
          [b, db],
        ].filter(([, v]) => Math.abs(v) > 1e-6);
      for (const [k, v] of moved) len[k] += v;
      if (moved.some(([k]) => len[k] < 3)) {
        mark('room', 'ask', misfitText(W, u, off, fmt));
        return none;
      }
      if (off > 1) mark('room', 'ask', misfitText(W, u, off, fmt));
      else if (off > 0.13)
        mark(
          'room',
          'check',
          `The walls miss each other by ${fmt(off)}. To close the room, ${moved
            .map(([k]) => `wall ${W[k].id} is now ${fmt(len[k])}`)
            .join(' and ')}.`,
        );
    }
  } else {
    const missing = W.map((_, k) => k).filter((k) => len[k] == null);
    if (missing.map(guess).includes(false)) return none;
  }

  let pts = [{ x: 0, y: 0 }];
  for (let k = 0; k < (r.closed ? n - 1 : n); k++)
    pts.push({ x: pts[k].x + len[k] * u[k][0], y: pts[k].y + len[k] * u[k][1] });
  let p = r.closed ? pts.map((q) => ({ ...q })) : G.openRoom(pts);
  W.forEach((w, k) => {
    if (w.open && same(p[k], pts[k])) p[k].open = true;
  });
  if (G.tangled(p)) {
    mark(
      'room',
      'ask',
      'With these sizes the walls run through each other. Check lengths and angles.',
    );
    return none;
  }
  const x0 = Math.min(...p.map((q) => q.x)),
    y0 = Math.min(...p.map((q) => q.y)),
    shift = (q) => ({ ...q, x: r4(q.x - x0), y: r4(q.y - y0) });
  p = p.map(shift);
  pts = pts.map(shift);
  const room = { w: Math.max(...p.map((q) => q.x)), d: Math.max(...p.map((q) => q.y)) };
  if (!G.isRect(p)) room.pts = p;
  return { room, pts, lengths: len };
}

/* Which walls do not fit together, in words */
function misfitText(W, u, off, fmt) {
  const help = 'Correct one of them, or empty it and the app works it out.';
  if (u.every(([x, y]) => Math.abs(x * y) < 1e-6))
    for (const a of [0, 1]) {
      const side = (s) => W.filter((_, k) => u[k][a] * s > 0.5),
        long = (w) => sum(w.map((q) => q.length.value ?? 0)),
        [p, q] = [side(1), side(-1)];
      if (Math.abs(long(p) - long(q)) > 0.13 && [...p, ...q].every((w) => w.length.value != null))
        return `The sizes do not match: ${names(p)} = ${fmt(long(p))}, but ${names(q)} across = ${fmt(long(q))}. ${help}`;
    }
  return `The walls end ${fmt(r16(off))} away from where they started. Correct a length or a corner angle.`;
}

/* ----- Windows and doors ----- */
function placeOpenings(r, kit, faces, mark, read) {
  const { fmt } = kit,
    items = [],
    spans = r.walls.map(() => []);
  r.openings.forEach((o, k) => {
    if (!o.use) return;
    const at = `open:${k}`,
      name = OPENINGS[o.kind],
      ask = (key, text, v) =>
        mark(at, 'ask', text, {
          fix: { label: `Use ${fmt(v)}`, path: ['openings', k, key], value: v },
        });
    if (!o.sure) mark(at, 'check', `Hard to read. Is this a ${name.toLowerCase()}?`);
    const j = r.walls.findIndex((w) => w.id === o.wall);
    if (j < 0) {
      mark(at, 'ask', 'It is not clear which wall this is in. Choose the wall, or leave it out.');
      return;
    }
    const f = faces[j];
    if (f.open) {
      mark(
        at,
        'ask',
        `Wall ${o.wall} was read as an open side. Choose another wall, or leave it out.`,
      );
      return;
    }
    let w = read(at, 'Width', o.width);
    if (w == null) {
      w = Math.min(USUAL[o.kind], f.len);
      ask('width', `No width was found. ${fmt(w)} is common.`, w);
    }
    let h = read(at, 'Height', o.height);
    if (h == null) {
      h = o.kind === 'window' ? WINDOW_H : DOOR_H;
      mark(at, 'check', `No height was found. ${fmt(h)} is used.`);
    }
    let z = 0;
    if (o.kind === 'window') {
      z = read(at, 'From floor', o.sill);
      if (z == null) {
        z = Math.max(0, WINDOW_TOP - h);
        mark(at, 'check', `No height from the floor was found. ${fmt(z)} is used.`);
      }
    }
    let s0 = read(at, 'From left corner', o.from);
    if (s0 == null) {
      const mid = o.place ?? 0.5;
      s0 = Math.max(0, Math.min(f.len - w, Math.round(mid * f.len - w / 2)));
      mark(
        at,
        'check',
        `No distance to the corner was found. It is ${o.place == null ? 'put in the middle of the wall' : 'placed as drawn'}, ${fmt(s0)} from the left.`,
      );
    }
    const base = kit.openings.find((q) => q.type === o.kind),
      [x, y] = G.at(f, s0 + w / 2, -f.t / 2);
    spans[j].push([s0, s0 + w]);
    items.push({
      ref: at,
      c: {
        ...base,
        code: { window: 'WIN', door: 'DOOR', opening: 'OPEN' }[o.kind] + fmt(w).replace('"', ''),
        name,
        tr: '',
        w,
        h,
        d: f.t,
      },
      x,
      y,
      rot: f.rot,
      z,
      over: {},
    });
  });
  return { items, spans };
}

/* ----- Cabinets and appliances ----- */
/* The height most of the wall cabinets on this plan have */
function usualHeight(r, kit) {
  const n = new Map();
  for (const i of r.items) {
    if (!i.use || i.row !== 'upper') continue;
    const h = i.height.value ?? kit.find(i.code)[0]?.h;
    if (h >= 29) n.set(h, (n.get(h) ?? 0) + 1);
  }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 30;
}

/* The catalog entry for an item of the plan, or null when it cannot be placed */
function pick(i, k, r, kit, mark, read) {
  const { fmt } = kit,
    ref = `item:${k}`,
    what = KINDS[i.kind],
    say = (level, text, more) => mark(ref, level, text, more);
  if (!i.sure) say('check', `Hard to read. Is this right: ${i.code || what.toLowerCase()}?`);
  const w = read(ref, 'Width', i.width),
    h = read(ref, 'Height', i.height),
    d = read(ref, 'Depth', i.depth),
    done = (c, over = {}, style = null) => {
      const s = { ...kit.size(c), ...over },
        row = APPLIANCE.has(c.type)
          ? c.type === 'hood' || c.type === 'micro'
            ? 'upper'
            : 'floor'
          : i.row;
      if (i.hinge === 'right') over.hinge = 'R';
      return { ref, i, c, row, w: s.w, h: s.h, d: s.d, z: over.z, over, style };
    };

  if (APPLIANCE.has(i.kind)) {
    const list = kit.appliances.filter((a) => a.type === i.kind),
      range = r.items.find((q) => q.use && q.kind === 'range' && q.wall === i.wall),
      usual = ((i.kind === 'hood' || i.kind === 'micro') && range?.width.value) || USUAL[i.kind],
      want = w ?? usual,
      c = list.reduce((a, b) => (Math.abs(b.w - want) < Math.abs(a.w - want) ? b : a)),
      over = {};
    if (w == null) say('check', `No width was found. ${fmt(want)} is used.`);
    if (want !== c.w)
      Object.assign(over, { w: want, name: `${c.name.replace(/ \d+"$/, '')} ${fmt(want)}` });
    if (h != null && h !== c.h) over.h = h;
    if (d != null && d !== c.d) over.d = d;
    return done(c, over);
  }

  const [hit, style] = i.code ? kit.find(i.code) : [null, null];
  if (hit && (hit.type === 'accessory' || !hit.w)) {
    say('check', `${hit.code} is not a cabinet. It is left out here: add it in the app.`);
    return null;
  }
  const types = typesOf(i.kind);
  if (hit) {
    if (!types.includes(hit.type) && i.kind !== 'other')
      say('check', `${hit.code} is "${hit.name}", but it looks like: ${what.toLowerCase()}.`);
    const trim = ['filler', 'panel'].includes(hit.type);
    for (const [v, q, word] of [
      [w, hit.w, 'wide'],
      [h, hit.h, 'high'],
      [d, hit.d, 'deep'],
    ])
      if (v != null && !trim && Math.abs(v - q) > 0.5)
        say(
          'check',
          `${hit.code} is ${fmt(q)} ${word}, but ${fmt(v)} was read. ${hit.code} is used.`,
        );
    return done(hit, trim ? cut(hit, i, w, r, kit) : {}, style);
  }
  if (i.kind === 'other') {
    say('ask', `Not known${i.label ? `: "${i.label}"` : ''}. Choose what it is, or leave it out.`);
    return null;
  }

  const vanity = i.kind.startsWith('vanity'),
    list = kit.items.filter(
      (c) =>
        types.includes(c.type) &&
        /^V/.test(c.code) === vanity &&
        /* a filler strip, not a panel at the end of a dishwasher */
        (i.kind !== 'filler' || c.d < 1),
    ),
    trim = USUAL[i.kind],
    want = w ?? trim;
  if (!list.length) {
    say(
      'ask',
      `This catalog has no ${what.toLowerCase()}. Leave it out, or choose something else.`,
    );
    return null;
  }
  if (want == null) {
    say('ask', 'No width was found. Type it, or leave it out.');
    return null;
  }
  const tall = i.kind === 'tall' || i.kind === 'oven',
    many = new Set(list.filter((c) => c.w === want).map((c) => c.h)).size > 1,
    high = h ?? (i.row === 'upper' ? usualHeight(r, kit) : tall ? 84 : null),
    score = (c) =>
      /* a filler is cut from the next wider piece */
      (i.kind === 'filler' && c.w < want ? 1e4 : 0) +
      Math.abs(c.w - want) * 100 +
      (high == null ? 0 : Math.abs(c.h - high) * 10) +
      (d == null ? 0 : Math.abs(c.d - d)) +
      /* the plain version before special ones */
      (c.type === types[0] ? 0 : 5) +
      (c.cfg ? 1 : 0),
    c = list.reduce((a, b) => (score(b) < score(a) ? b : a)),
    wide = Math.abs(c.w - want) > 0.05 && !trim ? `, ${fmt(c.w)} wide instead of ${fmt(want)}` : '',
    other =
      h != null && Math.abs(c.h - h) > 0.05 && !trim
        ? `, ${fmt(c.h)} high instead of ${fmt(h)}`
        : '';
  if (i.code)
    say('check', `${i.code} is not in the catalog. The nearest is ${c.code}${wide}${other}.`);
  else if (wide || other)
    say('check', `The catalog has no such size. The nearest is ${c.code}${wide}${other}.`);
  else if (i.kind === 'panel') say('check', `No code was found. ${c.code} is used.`);
  else say('info', `No code was found. ${c.code} fits.`);
  if (h == null && many && !trim) say('check', `No height was found. ${fmt(c.h)} is used.`);
  return done(c, trim ? cut(c, i, w, r, kit) : {});
}
/* Fillers are cut on site, so they are drawn at the size on the plan */
function cut(c, i, w, r, kit) {
  const o = {};
  if (c.type !== 'filler') return o;
  if (w != null && w !== c.w) o.w = w;
  if (i.row === 'upper') Object.assign(o, { d: 12, h: usualHeight(r, kit), z: UPPER_Z });
  return o;
}

/* Finds the distance from the left corner for one row of a wall */
function layRow({ k, row, rows, holes, len, before, lengths }, r, top, mark, read, fmt) {
  const list = rows[k][row],
    p0 = before < 0 ? null : rows[before][row].at(-1),
    square = before >= 0 && Math.abs(r.walls[before].corner - 90) < 0.1,
    after = k + 1 < rows.length ? k + 1 : r.closed ? 0 : -1,
    next = after < 0 ? null : rows[after][row][0],
    /* a corner cabinet on the next wall takes the end of this one */
    end =
      len -
      (next && CORNER.has(next.c.type) && Math.abs(r.walls[k].corner - 90) < 0.1 ? next.d : 0),
    near = Math.max(6, len * 0.08);
  let cursor = 0;
  if (list[0] && square && p0?.s0 != null && !CORNER.has(list[0].c.type))
    if (p0.s0 + p0.w > lengths[before] - list[0].d + 0.1) cursor = p0.d;
  const edges = row === 'upper' ? rows[k].floor.flatMap((p) => [p.s0, p.s0 + p.w]) : [];
  edges.push(...holes.flat());
  /* wall cabinets go on after a pantry or refrigerator that is too high to hang above */
  const past = (p, s) => {
    if (row === 'upper')
      for (const q of rows[k].floor)
        if (
          q.h > (p.h >= 29 ? UPPER_Z : top - p.h) + 0.1 &&
          s < q.s0 + q.w - 0.1 &&
          s + p.w > q.s0 + 0.1
        )
          s = q.s0 + q.w;
    return s;
  };
  list.forEach((p, n) => {
    const given = p.moved ? null : p.i.from.value;
    if (given != null) {
      p.s0 = given;
      read(p.ref, 'From left corner', p.i.from);
    } else {
      const over =
          (p.c.type === 'hood' || p.c.type === 'micro') &&
          rows[k].floor.find((q) => q.c.type === 'range'),
        drawn = p.i.place == null || p.moved ? null : p.i.place * len - p.w / 2;
      if (over) p.s0 = over.s0 + over.w / 2 - p.w / 2;
      else if (n === 0 && CORNER.has(p.c.type)) p.s0 = 0;
      else if (drawn == null || drawn <= cursor + near) {
        p.s0 = past(p, cursor);
        if (drawn == null && n === 0)
          mark(
            p.ref,
            'check',
            'No distance to the corner was found. It is put in the left corner.',
          );
      } else if (drawn + p.w >= end - near) p.s0 = Math.max(cursor, end - p.w);
      else {
        const snap = edges
          .flatMap((e) => [e, e - p.w])
          .filter((e) => Math.abs(e - drawn) < 4 && e >= cursor)
          .sort((a, b) => Math.abs(a - drawn) - Math.abs(b - drawn))[0];
        p.s0 = snap ?? Math.round(drawn);
        mark(
          p.ref,
          'check',
          `No distance to the corner was found. It is placed as drawn, ${fmt(p.s0)} from the left.`,
        );
      }
    }
    cursor = Math.max(cursor, p.s0 + p.w);
  });
}

/* A row of cabinets that stands free in the room */
function placeIsland(q, k, list, room, mark, read, fmt, add) {
  const at = `island:${k}`,
    size = [read(at, 'Length', q.width), read(at, 'Depth', q.depth)];
  if (!list.length) {
    mark(
      at,
      'check',
      `No cabinets were read for it${size[0] && size[1] ? ` (${fmt(size[0])} × ${fmt(size[1])})` : ''}, so it is not built. Add them in the app.`,
    );
    return;
  }
  let s = 0;
  for (const p of list) {
    p.s0 = p.i.from.value ?? s;
    s = Math.max(s, p.s0 + p.w);
  }
  const D = Math.max(...list.map((p) => p.d)),
    rot = FRONT[q.front],
    [ew, ed] = rot % 180 ? [D, s] : [s, D],
    spot = (v, name, share, most, side) => {
      const given = read(at, name, v);
      if (given != null) return given;
      const g = Math.round(Math.max(0, Math.min(most - side, (share ?? 0.5) * most - side / 2)));
      mark(
        at,
        'check',
        `${name}: no distance was found. ${share == null ? 'It is put in the middle' : 'It is placed as drawn'}, at ${fmt(g)}.`,
      );
      return g;
    },
    x = spot(q.left, 'From the left', q.x, room.w, ew) + ew / 2,
    y = spot(q.back, 'From the back', q.y, room.d, ed) + ed / 2,
    u = [G.cosd(rot), G.sind(rot)],
    n = [-u[1], u[0]];
  if (size[0] != null && Math.abs(size[0] - s) > 0.5)
    mark(at, 'info', `Its length is ${fmt(size[0])}. The cabinets take ${fmt(r16(s))} of it.`);
  for (const p of list) {
    const a = p.s0 + p.w / 2 - s / 2,
      b = p.d / 2 - D / 2;
    add(p, { x: x + u[0] * a + n[0] * b, y: y + u[1] * a + n[1] * b, rot });
  }
}
