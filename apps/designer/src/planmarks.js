/* Makes a plan description (the shape of planread.js) out of what is written on a page and where.
   The free reader on this computer is good at copying handwriting and at finding rectangles, and bad
   at explaining a room. So it only does the first, and the rest is worked out here with plain rules.
   Pure: no DOM, no network.

   A page is { room: box, texts: [{ text, bbox_2d }], boxes: [{ text, bbox_2d }] }, each box
   [left, top, right, bottom] from 0 to 1000 of the page.

   It knows rooms with four straight walls, seen from above. What it cannot place is never dropped:
   it becomes a doubt that the user sees. */
import { KINDS, inches } from './planread.js';

const none = { value: null, written: '', sure: false },
  SIDES = ['A', 'B', 'C', 'D'], // top, right, bottom, left: clockwise, as planread.js wants it
  NAMES = ['top', 'right', 'bottom', 'left'],
  /* how far from a wall something may be read and still stand on it: the rectangles are often read
     too small, and a cabinet is about 160 deep */
  NEAR = 90,
  /* a written length may differ this much from the drawing, because sketches are not to scale */
  ROUGH = 1.7;
const UPPER = new Set([
  'wall',
  'wallglass',
  'wallopen',
  'winerack',
  'wallcorner',
  'wallblind',
  'shelf',
  'hood',
  'micro',
]);
const CORNER = new Set(['corner', 'cornersink', 'wallcorner']);
const APPLIANCES = [
  ['dish', /^(?:DW|D\/W|DISH ?WASHER)\b/],
  ['range', /^(?:RANGE(?! ?HOOD)|STOVE|COOKTOP)\b/],
  ['fridge', /^(?:REF|REFRIG|REFRIGERATOR|FRIDGE|FRIG)\b/],
  ['hood', /^(?:RANGE ?)?HOOD\b/],
  ['micro', /^(?:MICRO|MICROWAVE|OTR|MW)\b/],
];
/* What a code that is not in the catalog looks like */
const GUESS = [
  [/^W ?\d/, 'wall'],
  [/^DB ?\d/, 'drawerbase'],
  [/^(?:SB|FSB) ?\d/, 'sink'],
  [/^(?:LS|LSB) ?\d/, 'corner'],
  [/^(?:BBC|BLB) ?\d/, 'blind'],
  [/^B ?\d/, 'base'],
  [/^(?:PC|UC|TP|WP|T) ?\d/, 'tall'],
];
const plain = (t) =>
  String(t)
    .replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ')
    .trim();
const key = (t) => plain(t).toUpperCase().replace(/\s/g, '');
const mid = ([x1, y1, x2, y2]) => [(x1 + x2) / 2, (y1 + y2) / 2];
const holds = ([x1, y1, x2, y2], [x, y], more = 0) =>
  x >= x1 - more && x <= x2 + more && y >= y1 - more && y <= y2 + more;
const boxOf = (b) => {
  if (!Array.isArray(b) || b.length !== 4 || !b.every(Number.isFinite)) return null;
  const v = b.map((q) => Math.max(0, Math.min(1000, q))),
    [x1, x2] = [v[0], v[2]].sort((a, c) => a - c),
    [y1, y2] = [v[1], v[3]].sort((a, c) => a - c);
  return [x1, y1, x2, y2];
};
const tidy = (list) =>
  (Array.isArray(list) ? list : []).slice(0, 300).flatMap((q) => {
    const box = boxOf(q?.bbox_2d);
    return box && typeof q.text === 'string' ? [{ text: plain(q.text).slice(0, 300), box }] : [];
  });

/* The first size in a text such as `door 32"` or `window 36 x 42` */
function sizesIn(t) {
  return plain(t)
    .replace(/[^0-9'"′″’”/. x×-]/gi, ' ')
    .split(/[x×]/i)
    .map((s) => {
      const written = s.trim().replace(/^[-.\s]+|[-.\s]+$/g, ''),
        v = written ? inches(written) : null;
      return v ? { value: v.in, written, sure: true } : null;
    });
}

/* What a text on the plan is. `find` looks a code up in the catalog, like in planbuild.js. */
export function sortText(text, find) {
  const t = plain(text),
    T = t.toUpperCase();
  if (!t) return null;
  if (/\b(?:CEILING|CLG)\b/.test(T)) {
    const s = sizesIn(t.replace(/ceiling|clg|height|ht\b/gi, ' '))[0];
    if (s) {
      /* 8 is feet, 96 is inches */
      const bare = !/['"′″’”]/.test(s.written);
      return {
        is: 'ceiling',
        size: bare && s.value < 20 ? { ...s, value: s.value * 12, sure: false } : s,
      };
    }
  }
  const hole = T.match(/^(WINDOW|WDW|DOOR|DOORWAY|OPENING)\b/)?.[1];
  if (hole) {
    const [w, h] = sizesIn(t.replace(/^[a-z]+/i, ' '));
    return {
      is: 'opening',
      kind: hole[0] === 'W' ? 'window' : hole === 'DOOR' ? 'door' : 'opening',
      width: w ?? none,
      height: h ?? none,
    };
  }
  /* "B24", "SB 36", "W2430 L" and what else the catalog knows */
  for (const code of [t, t.replace(/\s/g, ''), t.split(' ')[0]]) {
    if (!/\d/.test(code)) continue;
    const [hit] = find(code);
    if (hit) return { is: 'item', code: hit.code, kind: KINDS[hit.type] ? hit.type : 'other' };
  }
  for (const [kind, like] of APPLIANCES)
    if (like.test(T)) {
      const s = sizesIn(t.replace(/^[a-z/ ]+/i, ' '))[0];
      return { is: 'item', code: '', kind, width: s ?? none };
    }
  if (inches(t)) return { is: 'size', size: { value: inches(t).in, written: t, sure: true } };
  const own = T.match(/^[A-Z]{1,5} ?(\d\d)(\d\d)?(?!\d)[A-Z0-9-]{0,6}$/);
  if (own) {
    /* the size is in the code: B31 is 31 wide, W3142 is 31 wide and 42 high */
    const said = (v) => (v ? { value: +v, written: '', sure: true } : none);
    return {
      is: 'item',
      code: key(t),
      kind: GUESS.find(([like]) => like.test(T))?.[1] ?? 'other',
      width: said(own[1]),
      height: said(own[2]),
    };
  }
  return { is: 'note' };
}

/* The texts that a PDF gives away, in the shape of a page: a word can come in pieces there.
   list: [{ text, box, up }] with boxes in points of a page of w x h, in the order of the file; `up` is
   for writing that runs up or down the page. */
export function textsOf(list, w, h) {
  const out = [];
  for (const { text, box, up = false } of list) {
    if (!plain(text)) continue;
    const last = out.at(-1);
    if (last && last.up === up) {
      const [a, b] = [last.box, box],
        v = up ? 1 : 0,
        high = b[3 - v] - b[1 - v],
        level = Math.abs(a[1 - v] - b[1 - v]) + Math.abs(a[3 - v] - b[3 - v]) < high * 0.5,
        gap = Math.max(b[v] - a[v + 2], a[v] - b[v + 2]);
      if (level && gap > -high * 0.3 && gap < high * 0.4) {
        last.text += (gap > high * 0.15 ? ' ' : '') + text;
        last.box = [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](a[k], b[k]));
        continue;
      }
    }
    out.push({ text, box, up });
  }
  return out.map((t) => ({
    text: plain(t.text),
    bbox_2d: t.box.map((q, k) => Math.round((q / (k % 2 ? h : w)) * 1000)),
  }));
}
/* Enough cabinet codes among them to trust that the writing on the page is not part of a picture */
export const enough = (texts, find) =>
  texts.filter((t) => sortText(t.text, find)?.is === 'item').length >= 3;

const itemOf = (more) => ({
  row: 'floor',
  wall: '',
  code: '',
  label: '',
  width: none,
  height: none,
  depth: none,
  from: none,
  place: null,
  hinge: 'none',
  page: 1,
  sure: true,
  ...more,
});

/* pages: [{ room, texts, boxes, w, h, page }], w and h of the picture in points, page its number.
   plan: the number of the page that the user says is the plan.
   find: (code) => [catalog entry or null, door style]. Returns an answer for checkedPlan(). */
export function planFromMarks(pages, find, plan) {
  const doubts = [],
    notes = [],
    doubt = (text, page) => doubts.push({ text, page });
  const read = pages.map((p, k) => {
    const texts = tidy(p.texts),
      boxes = tidy(p.boxes);
    /* A text that was only given with its rectangle counts as well */
    const have = (list, b) => list.filter((q) => key(q.text) === key(b.text)).length;
    for (const b of boxes) if (b.text && have(texts, b) < have(boxes, b)) texts.push(b);
    return {
      page: p.page ?? k + 1,
      w: p.w || 1000,
      h: p.h || 1000,
      room: boxOf(p.room),
      boxes,
      texts: texts.map((t) => ({ ...t, ...sortText(t.text, find) })).filter((t) => t.is),
    };
  });
  const count = (p) => p.texts.filter((t) => t.is === 'item').length,
    isRoom = (p) => p.room && p.room[2] - p.room[0] > 150 && p.room[3] - p.room[1] > 150,
    main =
      read.find((p) => p.page === plan && isRoom(p)) ??
      read.filter(isRoom).reduce((a, b) => (a && count(a) >= count(b) ? a : b), null);
  const answer = {
    name: '',
    customer: '',
    address: '',
    ceiling: none,
    closed: true,
    walls: [],
    openings: [],
    islands: [],
    items: [],
    notes,
    doubts,
  };
  if (!main) return answer;

  for (const p of read) {
    for (const t of p.texts) {
      if (t.is === 'ceiling' && answer.ceiling.value == null) answer.ceiling = t.size;
      else if (t.is === 'ceiling' && t.size.value !== answer.ceiling.value)
        doubt(`There is a second ceiling height: ${t.text}`, p.page);
      else if (t.is === 'note') notes.push({ text: t.text, page: p.page });
      else if (p !== main && t.is !== 'ceiling') notes.push({ text: t.text, page: p.page });
    }
    if (p !== main)
      doubt(
        `The room is taken from page ${main.page}. What is written on page ${p.page} was only copied as notes.`,
        p.page,
      );
  }

  const { room, page } = main,
    [x1, y1, x2, y2] = room,
    far = ([a, b, c, d]) => [b - y1, x2 - c, y2 - d, a - x1],
    along = (k, [x, y]) => {
      const v = k % 2 ? (y - y1) / (y2 - y1) : (x - x1) / (x2 - x1);
      return Math.max(0, Math.min(1, k > 1 ? 1 - v : v));
    },
    /* the wall that a text stands next to */
    nearest = (box) => {
      const [x, y] = mid(box),
        out = [y1 - y, x - x2, y - y2, x1 - x],
        most = Math.max(...out);
      return { k: out.indexOf(most), away: Math.abs(most) };
    },
    drawn = [0, 1, 2, 3].map((k) =>
      Math.round(k % 2 ? ((y2 - y1) * main.h) / 1000 : ((x2 - x1) * main.w) / 1000),
    );

  /* ----- What stands on the walls ----- */
  const used = new Set(),
    things = main.texts
      .filter((t) => t.is === 'item')
      .map((t) => {
        const c = mid(t.box),
          away = (b) => Math.hypot(mid(b.box)[0] - c[0], mid(b.box)[1] - c[1]),
          /* the rectangle that was read with the same text, or else the one around the text */
          own =
            main.boxes
              .filter((b) => key(b.text) === key(t.text) && !used.has(b) && away(b) < 150)
              .sort((a, b) => away(a) - away(b))[0] ??
            main.boxes
              .filter((b) => holds(b.box, c, 8))
              .sort((a, b) => area(a.box) - area(b.box))[0];
        if (own) used.add(own);
        return { ...t, box: own?.box ?? t.box, alone: !own };
      });
  for (const b of main.boxes)
    if (!used.has(b) && !b.text)
      doubt('There is a rectangle without a code that can be read.', page);
  const touch = (box) => {
    const f = far(box);
    return [0, 1, 2, 3].filter((k) => f[k] < NEAR);
  };
  for (const t of things) t.sides = touch(t.box);
  for (const t of things) {
    if (CORNER.has(t.kind) && t.sides.length === 2) {
      /* the wall that starts in this corner: it is to the right of the corner */
      const [a, b] = t.sides;
      t.k = b - a === 1 ? b : a;
      t.place = 0;
    } else if (t.sides.length === 1) t.k = t.sides[0];
    else if (t.sides.length > 1) {
      /* in a corner of the room: it belongs to the longer row */
      const n = (k) => things.filter((q) => q !== t && q.sides.includes(k)).length,
        [a, b] = [...t.sides].sort((p, q) => n(q) - n(p));
      t.k = a;
      t.unsure = n(a) === n(b);
    }
  }
  /* A wall cabinet is often written below the base cabinet that it hangs over. In a corner of the
     room it would otherwise seem to stand on the other wall. */
  for (const t of things)
    if ((UPPER.has(t.kind) && !CORNER.has(t.kind)) || (t.k == null && t.alone)) {
      const c = mid(t.box),
        next = things
          .filter((q) => q.k != null && q !== t && !UPPER.has(q.kind))
          .map((q) => {
            const v = q.k % 2 ? 0 : 1,
              [lo, hi] = [q.box[1 - v], q.box[3 - v]],
              gap = Math.max(q.box[v] - c[v], c[v] - q.box[v + 2], 0);
            return { q, gap, over: c[1 - v] >= lo - 5 && c[1 - v] <= hi + 5 };
          })
          .filter((o) => o.over && o.gap < 80)
          .sort((a, b) => a.gap - b.gap)[0];
      if (next) t.k = next.q.k;
    }

  const free = [];
  for (const t of things) {
    const i = itemOf({
      kind: t.kind,
      code: t.code,
      label: t.text,
      width: t.width ?? none,
      height: t.height ?? none,
      row: UPPER.has(t.kind) ? 'upper' : 'floor',
      page,
      sure: !t.unsure && t.kind !== 'other',
    });
    if (t.k == null) free.push({ t, i });
    else
      answer.items.push(
        Object.assign(i, { wall: SIDES[t.k], place: t.place ?? along(t.k, mid(t.box)) }),
      );
    t.i = i;
  }
  if (free.length) {
    const b = free.map((f) => f.t.box),
      all = [
        Math.min(...b.map((q) => q[0])),
        Math.min(...b.map((q) => q[1])),
        Math.max(...b.map((q) => q[2])),
        Math.max(...b.map((q) => q[3])),
      ],
      wide = all[2] - all[0] >= all[3] - all[1],
      [x, y] = mid(all);
    answer.islands.push({
      id: 'I1',
      front: wide ? 'down' : 'right',
      left: none,
      back: none,
      x: along(0, [x, y]),
      y: along(1, [x, y]),
      width: none,
      depth: none,
      page,
    });
    free
      .sort((p, q) =>
        wide ? mid(p.t.box)[0] - mid(q.t.box)[0] : mid(q.t.box)[1] - mid(p.t.box)[1],
      )
      .forEach(({ i }) => answer.items.push(Object.assign(i, { wall: 'I1' })));
    doubt(
      `${free.map((f) => f.t.text).join(', ')}: drawn away from the walls, so taken as an island. Check which way the doors face.`,
      page,
    );
  }
  answer.items.sort((a, b) => a.wall.localeCompare(b.wall) || (a.place ?? 0) - (b.place ?? 0));

  /* ----- Windows and doors ----- */
  for (const t of main.texts)
    if (t.is === 'opening') {
      const { k, away } = nearest(t.box);
      answer.openings.push({
        kind: t.kind,
        wall: SIDES[k],
        width: t.width,
        height: t.height,
        sill: none,
        from: none,
        place: along(k, mid(t.box)),
        page,
        sure: away < 160,
      });
    }

  /* ----- The lengths of the walls ----- */
  const beside = [[], [], [], []];
  for (const t of main.texts)
    if (t.is === 'size') {
      const { k, away } = nearest(t.box);
      if (away < 160 && !things.some((q) => !q.alone && holds(q.box, mid(t.box))))
        beside[k].push(t);
      else doubt(`${t.text} is written inside the room. Is it a size that matters?`, page);
    }
  /* inches for each point of the drawing, from the cabinets and from the longest sizes */
  const rates = things
    .filter((t) => !t.alone && t.k != null && !CORNER.has(t.kind))
    .flatMap((t) => {
      const w = t.width?.value ?? find(t.code)[0]?.w,
        v = t.k % 2,
        px = ((t.box[v + 2] - t.box[v]) * (v ? main.h : main.w)) / 1000;
      return w && px > 5 ? [w / px] : [];
    });
  beside.forEach((list, k) => {
    if (list.length) rates.push(Math.max(...list.map((t) => t.size.value)) / drawn[k]);
  });
  rates.sort((a, b) => a - b);
  const rate = rates[rates.length >> 1];
  const lengths = beside.map((list, k) => {
    if (!list.length) return none;
    const want = drawn[k] * rate,
      off = (v) => Math.max(v / want, want / v),
      sum = list.reduce((s, t) => s + t.size.value, 0),
      one = list.reduce((a, b) => (off(b.size.value) < off(a.size.value) ? b : a)),
      chain = list.length > 1 && off(sum) < off(one.size.value) && off(sum) < 1.15,
      value = chain ? sum : one.size.value,
      fits = off(value) < ROUGH,
      taken = fits ? (chain ? list : [one]) : [];
    for (const t of list)
      if (!taken.includes(t))
        doubt(
          `${t.text} is written at the ${NAMES[k]} side. It does not look like the length of the wall. What is it for?`,
          page,
        );
    return fits
      ? {
          value,
          written: taken
            .map((t) => t.text)
            .join(' + ')
            .slice(0, 40),
          sure: !chain,
        }
      : none;
  });
  /* Boxes that are drawn against each other stand against each other, also when the sketch is not to
     scale: each one starts where the one before it ends. From a photo the reader finds small gaps
     that are not there, so a gap counts only from about 7 inches on a wall of 13 feet. */
  for (const k of [0, 1, 2, 3]) {
    const long = lengths[k].value ?? lengths[(k + 2) % 4].value,
      span = (t) => {
        const a = along(k, [t.box[0], t.box[1]]),
          b = along(k, [t.box[2], t.box[3]]);
        return [Math.min(a, b), Math.max(a, b)];
      },
      row = things
        .filter((t) => t.k === k && !t.alone && t.i.row === 'floor')
        .sort((a, b) => span(a)[0] - span(b)[0]);
    let end = null; // in inches
    row.forEach((t, n) => {
      const w = t.width?.value ?? find(t.code)[0]?.w;
      if (!long || !w) return (end = null);
      const [lo] = span(t),
        joined = end != null && Math.abs(lo - span(row[n - 1])[1]) < 0.045,
        start = joined ? end : lo < 0.03 ? 0 : t.i.place * long - w / 2;
      if (joined || start === 0) t.i.place = Math.min(1, (start + w / 2) / long);
      end = start + w;
    });
  }
  answer.walls = SIDES.map((id, k) => ({
    id,
    length: lengths[k],
    drawn: drawn[k],
    corner: 90,
    cornerSure: true,
    open: false,
    page,
  }));
  doubt(
    'The free reader takes every room as a rectangle with four walls. Is that right here? Compare every size and code with the plan as well.',
    page,
  );
  return answer;
}

const area = ([a, b, c, d]) => (c - a) * (d - b);
