/* What is on every slide of the presentation, and where. Pure and unit-tested; pptx.js writes it down.

   facts: { name, customer, day, company, phone, logo, cover, pictures: [{ name, src, w, h }], plan,
     walls: [{ name, src, w, h }], finishes: [{ part, name, detail?, color or src }],
     cabinets: [{ nums, code, name, style?, size, qty }], totals: [[text, amount]] }
   A picture is { src: data URL, w, h }; for the plan and the walls w and h are inches in the kitchen.
   `picks` says which of them the user wants. Money is only in `totals`, and that is only on a slide when
   `picks.total` is true. */
import { LAYOUTS, W } from './pptx.js';

/* Where a drawing may be on a slide: under the title, or beside it and then higher */
const LEFT = 0.6,
  RIGHT = W - 0.6,
  TOP = 1.2,
  BOTTOM = 6.95,
  WIDE = RIGHT - LEFT,
  TALL = BOTTOM - TOP;
/* The part of a slide that a large picture covers. Pictures of views are made in this shape. */
export const SCREEN = [W, 6.68];
const BAND = [W, 4.95];

/* How many lines a text takes in a width of w inches. Letters are about half as wide as high. */
export function linesOf(text, size, w) {
  const most = Math.max(1, Math.floor((w * 72) / (size * 0.55)));
  let lines = 1,
    used = 0;
  for (const word of String(text).split(/\s+/)) {
    const more = used ? used + 1 + word.length : word.length;
    if (more <= most) used = more;
    else {
      lines += (used ? 1 : 0) + Math.ceil(word.length / most) - 1;
      used = word.length % most || most;
    }
  }
  return lines;
}
/* The largest of these sizes at which a text needs no more than `most` lines; undefined for the first,
   which is the size of the layout */
const sizeFor = (text, w, most, sizes) => {
  const k = sizes.findIndex((s) => linesOf(text, s, w) <= most);
  return k === 0 ? undefined : sizes.at(k);
};
const short = (text, most) => {
  const t = String(text ?? '').trim();
  return t.length > most ? t.slice(0, most - 1).trimEnd() + '\u2026' : t;
};

/* The part of a picture that fills a place of w x h; more of the top is cut than of the bottom */
export function cover(p, [w, h]) {
  const have = p.w / p.h,
    want = w / h;
  if (have > want) {
    const cut = (1 - want / have) / 2;
    return [cut, 0, cut, 0];
  }
  const cut = 1 - have / want;
  return [0, cut * 0.55, 0, cut * 0.45];
}
/* As large as possible inside a box, in the middle of it */
export function inside(p, [x, y, w, h]) {
  const k = Math.min(w / p.w, h / p.h),
    [a, b] = [p.w * k, p.h * k];
  return [x + (w - a) / 2, y + (h - b) / 2, a, b];
}
const picture = (p, name, alt, box, crop) => ({ is: 'picture', name, alt, src: p.src, box, crop });
const title = (text, w = LAYOUTS.plain.title.box[2]) => ({
  is: 'title',
  text: short(text, 90),
  size: sizeFor(short(text, 90), w, 1, [28, 24, 20, 16]),
});

function first(f) {
  const name = f.name || 'Kitchen',
    at = f.cover ? 0 : -2.4,
    move = ([x, y, w, h]) => [x, y + at, w, h],
    { title: t, sub } = LAYOUTS.title,
    [rx, rw] = [RIGHT - 3.6, 3.6],
    logo = f.logo && inside(f.logo, [0, 0, 2.9, 0.85]),
    shapes = [];
  if (f.cover)
    shapes.push(
      picture(f.cover, 'Picture of the kitchen', name, [0, 0, ...BAND], cover(f.cover, BAND)),
    );
  shapes.push(
    {
      is: 'title',
      text: short(name, 110),
      size: sizeFor(short(name, 110), t.box[2], 1, [36, 28, 24]),
      box: at ? move(t.box) : undefined,
    },
    {
      is: 'sub',
      box: at ? move(sub) : undefined,
      lines: [
        ...(f.customer ? [{ text: short(f.customer, 80), size: 18 }] : []),
        { text: f.day, size: 14, color: 'mut' },
      ],
    },
  );
  if (logo)
    shapes.push(
      picture(f.logo, 'Logo', f.company || 'Logo', [RIGHT - logo[2], 5.3 + at, logo[2], logo[3]]),
    );
  const lines = [
    ...(f.company
      ? [
          {
            text: short(f.company, 60),
            size:
              sizeFor(short(f.company, 60), rw, 1, logo ? [14, 12, 10] : [20, 16, 12]) ??
              (logo ? 14 : 20),
            strong: true,
            align: 'r',
          },
        ]
      : []),
    ...(f.phone ? [{ text: short(f.phone, 60), size: 14, color: 'mut', align: 'r' }] : []),
  ];
  if (lines.length)
    shapes.push({
      is: 'text',
      name: 'Company',
      box: [rx, (logo ? 6.25 : 5.6) + at, rw, 0.8],
      lines,
    });
  return { layout: 'title', shapes };
}

function large(p) {
  const [w, h] = SCREEN,
    crop = cover(p, SCREEN),
    lost = Math.max(...crop) * 2,
    name = p.name || 'Picture';
  return {
    layout: 'picture',
    shapes: [
      {
        is: 'title',
        text: short(name, 70),
        size: sizeFor(short(name, 70), LAYOUTS.picture.title.box[2], 1, [20, 16, 12]),
      },
      /* a picture of quite another shape is shown whole */
      lost > 0.16
        ? picture(p, name, name, inside(p, [LEFT, 0.35, WIDE, h - 0.4]))
        : picture(p, name, name, [0, 0, w, h], crop),
    ],
  };
}

/* One drawing: under the title, or beside it when that makes it clearly larger */
function drawing(p, name, alt) {
  const under = inside(p, [LEFT, TOP, WIDE, TALL]),
    column = 2.7,
    beside = inside(p, [LEFT + column + 0.2, 0.4, WIDE - column - 0.2 + 0.2, BOTTOM - 0.4]),
    side = beside[2] > under[2] * 1.06 && linesOf(name, 28, column) === 1;
  return {
    layout: 'plain',
    shapes: [
      side ? { ...title(name), box: [LEFT, 0.35, column, 0.65] } : title(name),
      picture(p, name, alt, side ? beside : under),
    ],
  };
}

/* Two walls share a slide when their smallest texts stay at least this large: points on the slide for an
   inch in the kitchen. The sizes in the drawings are 4.4 inches high. */
const READ = 2.2,
  GAP = 0.5,
  CAPTION = 0.4;
export function wallSlides(walls) {
  const out = [];
  for (let n = 0; n < walls.length; n++) {
    const [a, b] = [walls[n], walls[n + 1]],
      k = b && Math.min((WIDE - GAP) / (a.w + b.w), (TALL - CAPTION) / Math.max(a.h, b.h));
    if (!b || k * 72 < READ) {
      out.push(drawing(a, a.name, `${a.name} seen from the front, with sizes`));
      continue;
    }
    n++;
    const x0 = LEFT + (WIDE - GAP - (a.w + b.w) * k) / 2,
      /* both stand on the same floor line, and the captions stay close to them */
      high = Math.max(a.h, b.h) * k,
      y0 = TOP + (TALL - CAPTION - high) / 2;
    out.push({
      layout: 'plain',
      shapes: [
        title(`${a.name} and ${b.name}`),
        ...[
          [a, x0],
          [b, x0 + a.w * k + GAP],
        ].flatMap(([p, x]) => [
          {
            is: 'text',
            name: `Name of ${p.name}`,
            box: [x, y0, p.w * k, CAPTION],
            at: 'ctr',
            lines: [
              { text: short(p.name, 40), size: 14, color: 'mut', strong: true, align: 'ctr' },
            ],
          },
          picture(p, p.name, `${p.name} seen from the front, with sizes`, [
            x,
            y0 + CAPTION + high - p.h * k,
            p.w * k,
            p.h * k,
          ]),
        ]),
      ],
    });
  }
  return out;
}

/* Rows over as many slides as they need */
function pages(rows, room) {
  const out = [[]];
  let used = 0;
  for (const r of rows) {
    if (used + r.h > room && out.at(-1).length) {
      out.push([]);
      used = 0;
    }
    out.at(-1).push(r);
    used += r.h;
  }
  return out;
}
const tableSlides = (name, cols, rows, head) =>
  pages(rows, TALL - (head?.h ?? 0)).map((page) => ({
    layout: 'plain',
    shapes: [
      title(name),
      {
        is: 'table',
        name,
        x: LEFT,
        y: TOP,
        cols,
        head: !!head,
        rows: head ? [head, ...page] : page,
      },
    ],
  }));

function finishSlides(finishes) {
  const cols = [1.7, 3.1, WIDE - 4.8],
    h = Math.min(0.82, Math.max(0.6, TALL / finishes.length));
  return tableSlides(
    'Finishes',
    cols,
    finishes.map((q) => ({
      h,
      cells: [
        q.src ? { src: q.src } : { color: q.color },
        { lines: [{ text: q.part, size: 14, color: 'mut' }] },
        {
          lines: [
            { text: short(q.name, 70), size: 16, strong: true },
            ...(q.detail ? [{ text: short(q.detail, 90), size: 12, color: 'mut' }] : []),
          ],
        },
      ],
    })),
  );
}

function cabinetSlides(list) {
  const two = list.some((r) => r.style),
    size = 12,
    cols = [
      ['No', 1.3],
      ['Code', 1.75],
      ['Description', 0],
      ...(two ? [['Cabinet color', 2.3]] : []),
      ['Size (W\u00d7H\u00d7D)', 2.5],
      ['Qty', 0.7, 'r'],
    ];
  cols[2][1] = WIDE - cols.reduce((a, c) => a + c[1], 0);
  const row = (texts, look = () => ({})) => {
      const lines = Math.max(...texts.map((t, k) => linesOf(t, size, cols[k][1] - 0.2)));
      return {
        h: Math.max(0.36, (lines * size * 1.36) / 72 + 0.1),
        cells: texts.map((text, k) => ({
          lines: [{ text, size, align: cols[k][2], ...look(k) }],
        })),
      };
    },
    head = row(
      cols.map((c) => c[0]),
      () => ({ color: 'mut', strong: true }),
    );
  return tableSlides(
    'Cabinet list',
    cols.map((c) => c[1]),
    list.map((r) =>
      row(
        [r.nums, r.code, short(r.name, 90), ...(two ? [r.style || ''] : []), r.size, String(r.qty)],
        (k) => (k === 1 ? { strong: true } : k === 0 ? { color: 'mut' } : {}),
      ),
    ),
    head,
  );
}

/* The same lines as under the quote; the last one is the total */
const totalSlides = (totals) =>
  tableSlides(
    'Price',
    [5.6, 2.6],
    totals.map(([text, amount], n) => {
      const last = n === totals.length - 1,
        look = { size: last ? 24 : 16, strong: last };
      return {
        h: last ? 0.8 : Math.max(0.46, linesOf(text, 16, 5.4) * 0.31 + 0.1),
        cells: [{ lines: [{ text, ...look }] }, { lines: [{ text: amount, ...look, align: 'r' }] }],
      };
    }),
  );

export function deckOf(facts, picks) {
  const f = facts,
    some = (on, list) => on && list?.length > 0;
  return [
    first(f),
    ...(f.pictures ?? []).map(large),
    ...(picks.plan && f.plan
      ? [drawing(f.plan, 'Floor plan', 'The floor plan from above, with sizes')]
      : []),
    ...(some(picks.walls, f.walls) ? wallSlides(f.walls) : []),
    ...(some(picks.finishes, f.finishes) ? finishSlides(f.finishes) : []),
    ...(some(picks.cabinets, f.cabinets) ? cabinetSlides(f.cabinets) : []),
    ...(picks.total === true && some(true, f.totals) ? totalSlides(f.totals) : []),
  ];
}
