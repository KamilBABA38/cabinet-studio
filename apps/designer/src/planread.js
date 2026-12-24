/* The description of a plan that the AI gives back, and the check it has to pass.
   Pure: no DOM, no network. A reader asks for this shape, planbuild.js makes a kitchen from it.

   A reader is what turns pictures of pages into a plan. planwindow.js knows only this much of it, so
   the free one on this computer (planlocal.js) and an online one can take each other's place:

   { key: null, or when the user has to type in a key { title, about: [text], hint, saved,
       wrong(typed): what is wrong with it, or '' },
     before(images): { title, lines: [text], button, cost: null or [from, to] in dollars },
     async read({ images: [{ page, part?, w, h, data: JPEG in base64, texts?: what a PDF says itself,
       see textsOf() in planmarks.js }], pages: how many,
       plan: the number of the page with the room,
       codes: [cabinet code], find: (code) => [catalog entry or null, door style], key, signal: AbortSignal,
       step(text, share that is done) }):
       { plan: from checkedPlan(), cost: dollars, 0 when it is free } }

   read() throws a ReadError with a text for the user, and has to end when `signal` says so.

   Everything in here came from a file that somebody else may have written, so nothing is trusted:
   a wrong shape is refused, and a value that cannot be right is taken out and reported. */

const obj = (properties) => ({
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  }),
  list = (items) => ({ type: 'array', items }),
  text = { type: 'string' },
  whole = { type: 'integer' },
  number = { type: ['number', 'null'] },
  oneOf = (...values) => ({ type: 'string', enum: values }),
  size = { $ref: '#/$defs/size' };

/* What an item is. These are the types of core.js, with two for bathrooms and one for the rest. */
export const KINDS = {
  base: 'Base cabinet',
  basefull: 'Base cabinet, full height door',
  drawerbase: 'Drawer base',
  sink: 'Sink base',
  farmsink: 'Farm sink base',
  cornersink: 'Corner sink base',
  waste: 'Pull-out or trash base',
  microbase: 'Microwave base',
  blind: 'Base blind corner',
  corner: 'Lazy Susan corner',
  vanity: 'Vanity sink base',
  vanitydrawer: 'Vanity drawer base',
  wall: 'Wall cabinet',
  wallglass: 'Wall cabinet, glass door',
  wallopen: 'Wall microwave or open cabinet',
  winerack: 'Wine rack',
  wallcorner: 'Wall corner cabinet',
  wallblind: 'Wall blind corner',
  shelf: 'Floating shelf',
  ctd: 'Countertop drawers',
  tall: 'Pantry',
  oven: 'Oven cabinet',
  filler: 'Filler',
  panel: 'Panel',
  range: 'Range',
  dish: 'Dishwasher',
  fridge: 'Refrigerator',
  hood: 'Hood',
  micro: 'Over-range microwave',
  other: 'Something else',
};
export const OPENINGS = { window: 'Window', door: 'Door', opening: 'Opening without door' };

export const SCHEMA = {
  ...obj({
    name: text,
    customer: text,
    address: text,
    ceiling: size,
    closed: { type: 'boolean' },
    walls: list(
      obj({
        id: text,
        length: size,
        drawn: number,
        corner: number,
        cornerSure: { type: 'boolean' },
        open: { type: 'boolean' },
        page: whole,
      }),
    ),
    openings: list(
      obj({
        kind: oneOf(...Object.keys(OPENINGS)),
        wall: text,
        width: size,
        height: size,
        sill: size,
        from: size,
        place: number,
        page: whole,
        sure: { type: 'boolean' },
      }),
    ),
    islands: list(
      obj({
        id: text,
        front: oneOf('down', 'left', 'up', 'right'),
        left: size,
        back: size,
        x: number,
        y: number,
        width: size,
        depth: size,
        page: whole,
      }),
    ),
    items: list(
      obj({
        kind: oneOf(...Object.keys(KINDS)),
        row: oneOf('floor', 'upper'),
        wall: text,
        code: text,
        label: text,
        width: size,
        height: size,
        depth: size,
        from: size,
        place: number,
        hinge: oneOf('left', 'right', 'none'),
        page: whole,
        sure: { type: 'boolean' },
      }),
    ),
    notes: list(obj({ text, page: whole })),
    doubts: list(obj({ text, page: whole })),
  }),
  $defs: {
    size: obj({
      value: number,
      written: text,
      sure: { type: 'boolean' },
    }),
  },
};

const typeOf = (v) =>
  v === null
    ? 'null'
    : Array.isArray(v)
      ? 'array'
      : Number.isInteger(v)
        ? 'integer'
        : typeof v === 'number' && !Number.isFinite(v)
          ? 'nothing'
          : typeof v;

/* The first place where a value differs from a schema, or null when it fits */
export function misfit(v, s = SCHEMA, at = 'plan') {
  if (s.$ref) return misfit(v, SCHEMA.$defs[s.$ref.split('/').at(-1)], at);
  const t = typeOf(v),
    want = [s.type].flat();
  if (!want.includes(t) && !(t === 'integer' && want.includes('number'))) return at;
  if (s.enum && !s.enum.includes(v)) return at;
  if (t === 'object') {
    const extra = Object.keys(v).find((k) => !Object.hasOwn(s.properties, k)),
      miss = s.required.find((k) => !Object.hasOwn(v, k));
    if (extra ?? miss) return `${at}.${extra ?? miss}`;
    for (const k of s.required) {
      const m = misfit(v[k], s.properties[k], `${at}.${k}`);
      if (m) return m;
    }
  }
  if (t === 'array')
    for (let k = 0; k < v.length; k++) {
      const m = misfit(v[k], s.items, `${at}[${k}]`);
      if (m) return m;
    }
  return null;
}

/* 34, 34.5, 34 1/2, 34-1/2 or 1/2 */
function mixed(t) {
  const m = t.match(/^(?:(\d+)\/(\d+)|(\d+(?:\.\d+)?)(?:(?:\s+|\s*-\s*)(\d+)\/(\d+))?)$/);
  if (!m) return null;
  const top = m[1] ?? m[4] ?? 0,
    low = m[2] ?? m[5] ?? 1;
  return +low && +top < +low ? +(m[3] ?? 0) + top / low : null;
}
/* Inches in a size written by hand: 12'-6 1/2", 12 ft 6 in, 150", 34 1/2. `bare` = no unit was
   written. Null when it is not surely a size. */
export function inches(t) {
  const s = String(t)
      .trim()
      .toLowerCase()
      .replace(/[′’‘`]/g, "'")
      .replace(/''|[″”“]/g, '"')
      .replace(/(\d)\s*(?:ft|feet|foot)\b\.?/g, "$1'")
      .replace(/(\d)\s*(?:inches|inch|in)\b\.?/g, '$1"'),
    m = s.match(/^(?:(\d+(?:\.\d+)?)'\s*-?\s*)?(.*?)\s*("?)$/);
  if (!m[2]) return m[1] && !m[3] ? { in: m[1] * 12, bare: false } : null;
  const v = mixed(m[2]);
  if (v == null || (m[1] && v >= 12)) return null;
  return { in: (m[1] ?? 0) * 12 + v, bare: !m[1] && !m[3] };
}

/* No kitchen has sizes outside these limits, in inches */
const LIMITS = {
  ceiling: [72, 240],
  wall: [3, 1200],
  width: [0.25, 240],
  height: [0.25, 240],
  depth: [0.25, 120],
  sill: [0, 120],
  from: [0, 1200],
  left: [0, 1200],
  back: [0, 1200],
};
const MOST = { walls: 40, openings: 60, islands: 12, items: 200, notes: 60, doubts: 60 };
/* Nobody needs control characters or invisible marks in a name or a note */
const clean = (t, most) =>
  t
    .replace(/[\p{Cc}\p{Cf}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, most);

export class PlanError extends Error {}
class NoWalls extends PlanError {}

/* Takes the answer of the AI and returns a reading that is safe to work with.
   Throws a PlanError when there is nothing to work with. */
export function checkReading(answer, pages = 1) {
  const bad = misfit(answer);
  if (bad) throw new PlanError(`The answer has a mistake at ${bad}.`);
  for (const [k, n] of Object.entries(MOST))
    if (answer[k].length > n) throw new PlanError(`The answer has too many ${k}.`);
  if (!answer.walls.length) throw new NoWalls('No walls were found.');

  const doubts = answer.doubts.map((d) => ({ text: clean(d.text, 300), page: d.page })),
    page = (n) => Math.max(1, Math.min(pages, n)),
    share = (v) => (v == null || v < 0 || v > 1 ? null : v),
    take = (s, what, name, p) => {
      const written = clean(s.written, 40),
        [lo, hi] = LIMITS[what];
      let { value, sure } = s;
      if (value != null && !(value >= lo && value <= hi)) {
        doubts.push({
          text: `${name}: ${value}" cannot be right, so it was left out.`,
          page: p,
        });
        value = null;
      }
      if (value != null) value = Math.round(value * 16) / 16;
      return { value, written, sure: value != null && sure };
    },
    ids = new Set(),
    id = (t, k, prefix) => {
      let v = clean(t, 12) || prefix + (k + 1);
      while (ids.has(v)) v += '*';
      ids.add(v);
      return v;
    };

  const walls = answer.walls.map((w, k) => {
    const n = id(w.id, k, 'W'),
      p = page(w.page),
      ok = w.corner != null && w.corner >= 20 && w.corner <= 340;
    if (w.corner != null && !ok)
      doubts.push({
        text: `Corner after wall ${n}: ${w.corner}° cannot be right. 90° is used.`,
        page: p,
      });
    return {
      id: n,
      length: take(w.length, 'wall', `Wall ${n}`, p),
      drawn: w.drawn > 0 ? w.drawn : null,
      corner: ok ? w.corner : 90,
      cornerSure: ok && w.cornerSure,
      open: w.open,
      page: p,
    };
  });
  const islands = answer.islands.map((q, k) => {
    const n = id(q.id, k, 'I'),
      p = page(q.page),
      t = (key) => take(q[key], key, `Island ${n}`, p);
    return {
      id: n,
      front: q.front,
      left: t('left'),
      back: t('back'),
      x: share(q.x),
      y: share(q.y),
      width: t('width'),
      depth: t('depth'),
      page: p,
    };
  });
  const openings = answer.openings.map((o) => {
    const p = page(o.page),
      t = (key) => take(o[key], key, OPENINGS[o.kind], p);
    return {
      kind: o.kind,
      wall: clean(o.wall, 12),
      width: t('width'),
      height: t('height'),
      sill: t('sill'),
      from: t('from'),
      place: share(o.place),
      page: p,
      sure: o.sure,
      use: true,
    };
  });
  const items = answer.items.map((i) => {
    const p = page(i.page),
      code = clean(i.code, 24),
      t = (key) => take(i[key], key, code || KINDS[i.kind], p);
    return {
      kind: i.kind,
      row: i.row,
      wall: clean(i.wall, 12),
      code,
      label: clean(i.label, 80),
      width: t('width'),
      height: t('height'),
      depth: t('depth'),
      from: t('from'),
      place: share(i.place),
      hinge: i.hinge,
      page: p,
      sure: i.sure,
      use: i.kind !== 'other' || !!code,
    };
  });
  return {
    name: clean(answer.name, 80),
    customer: clean(answer.customer, 80),
    address: clean(answer.address, 160),
    ceiling: take(answer.ceiling, 'ceiling', 'Ceiling', 1),
    closed: answer.closed && walls.length > 2,
    walls,
    openings,
    islands,
    items,
    notes: answer.notes
      .map((n) => ({ text: clean(n.text, 300), page: page(n.page), use: true }))
      .filter((n) => n.text),
    doubts: doubts.map((d) => ({ ...d, page: page(d.page) })).filter((d) => d.text),
  };
}

/* Why a plan could not be read, in words for the user. More that it can hold: `stopped` = the user
   stopped it, `key` = the key is the problem, `cost` = what the try cost. */
export class ReadError extends Error {
  constructor(text, more = {}) {
    super(text);
    Object.assign(this, more);
  }
}
/* What every reader ends with: the check of its answer */
export function checkedPlan(answer, pages, cost = 0) {
  try {
    return { plan: checkReading(answer, pages), cost };
  } catch (e) {
    if (!(e instanceof PlanError)) throw e;
    throw new ReadError(
      e instanceof NoWalls
        ? 'No room was found on these pages. Use a page that shows the walls from above, upright and sharp.'
        : 'The answer of the AI was not usable. Try again.',
      { cost },
    );
  }
}
