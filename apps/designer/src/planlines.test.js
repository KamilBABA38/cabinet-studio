import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { lineCraftItems } from './linecraft.js';
import { buildLines, codesIn, planFromLines, shapesOf } from './planlines.js';

const items = lineCraftItems(),
  app = (code, type, w, h, d) => ({ code, name: `${type} ${w}"`, type, w, h, d, src: 'app' }),
  bare = (t) => t.toUpperCase().replace(/[^A-Z0-9]/g, ''),
  kit = {
    items,
    appliances: [
      app('RANGE30', 'range', 30, 36, 26),
      app('RANGE36', 'range', 36, 36, 26),
      app('DW24', 'dish', 24, 34.5, 24),
      app('REF36', 'fridge', 36, 70, 30),
      app('HOOD30', 'hood', 30, 30, 20),
      app('OTR30', 'micro', 30, 16.5, 16),
    ],
    openings: [
      { type: 'window', code: 'WIN36', w: 36, h: 42, d: 4.5, src: 'open' },
      { type: 'door', code: 'DOOR32', w: 32, h: 80, d: 4.5, src: 'open' },
      { type: 'opening', code: 'OPEN36', w: 36, h: 80, d: 4.5, src: 'open' },
    ],
    find: (code) => {
      const by = (t) => items.find((i) => bare(i.code) === t),
        s = bare(code).match(/^(SW|SD|SG|SE)(.+)$/);
      return by(bare(code))
        ? [by(bare(code)), null]
        : s && by(s[2])
          ? [by(s[2]), s[1]]
          : [null, null];
    },
    fmt: (v) => `${Math.round(v * 16) / 16}"`,
  };

/* An invented kitchen in inches: a wall at the top and one at the right */
const rect = (x, y, w, d) => [
    [x, y],
    [x + w, y],
    [x + w, y + d],
    [x, y + d],
  ],
  /* with the marks where the doors end, on the front at the bottom or at the left */
  down = (x, y, w, d) => [
    [x, y],
    [x + w, y],
    [x + w, y + d],
    [x + w - 3, y + d],
    [x + 3, y + d],
    [x, y + d],
  ],
  left = (x, y, d, w) => [
    [x, y],
    [x + d, y],
    [x + d, y + w],
    [x, y + w],
    [x, y + w - 3],
    [x, y + 3],
  ],
  DRAWN = [
    rect(0, 0, 124.5, 4.5),
    rect(120, 0, 4.5, 100),
    rect(24, -0.5, 36, 5.5), // the window
    down(0, 4.5, 24, 24),
    down(24, 4.5, 36, 24),
    rect(60, 4.5, 24, 24), // the dishwasher
    [
      [84, 4.5],
      [120, 4.5],
      [120, 40.5],
      [96, 40.5],
      [96, 28.5],
      [84, 28.5],
    ],
    left(96, 40.5, 24, 18),
    rect(96, 58.5, 24, 2.5), // a filler
    down(0, 4.5, 24, 12),
    down(0, 4.5, 24, 12), // drawn twice
  ],
  SAID = [
    ['B24', 12, 22, 0],
    ['SB36', 42, 22, 0],
    ['DISHWASHER', 72, 22, 0],
    ['LSB36', 105, 22, 0],
    ['B18-LBF335', 100, 52, 90],
    ['W2430', 12, 10, 0],
    ['XX99', 60, 60, 0],
  ];
/* turn: quarter turns of the whole page; scale: points per inch */
const page = (turn = 0, scale = 1.7) => {
    const at = ([x, y]) => {
      for (let k = 0; k < turn; k++) [x, y] = [-y, x];
      return [900 + x * scale, 900 + y * scale];
    };
    return {
      shapes: DRAWN.map((p) => ({ pts: p.map(at) })),
      texts: SAID.map(([text, x, y, t]) => ({ text, at: at([x, y]), turn: t + 90 * turn })),
    };
  },
  read = (p) => {
    const lines = planFromLines(p, kit);
    return { lines, items: lines.items, openings: lines.windows, ceiling: { value: null }, ok: {} };
  },
  build = (p) => buildLines(read(p), kit),
  item = (b, code) => b.items.find((i) => i.c.code === code),
  says = (b) => b.marks.map((m) => m.text).join('\n');

describe('codes in a text', () => {
  const list = (t) => codesIn(t, kit).map((q) => `${q.c?.code ?? '?'} ${q.hand ?? ''}`.trim());
  it('finds the hinges and codes that stand close together', () => {
    expect(list('B24')).toEqual(['B24']);
    expect(list('B21-L')).toEqual(['B21 L']);
    expect(list('B21-RBF335')).toEqual(['B21 R', 'WF342']);
    expect(list('VF335 VSD3621DD')).toEqual(['WF342', 'VSD3621DD']);
  });
  it('gives back an unknown code, and takes sizes and words for what they are', () => {
    expect(list('XX99')).toEqual(['?']);
    for (const t of ['36', '11 1/2"', 'Kitchen', 'First floor']) expect(list(t)).toEqual([]);
  });
});

describe('a plan that is made of lines', () => {
  it('copies every cabinet to its exact place', () => {
    const b = build(page()),
      at = (code) => {
        const i = item(b, code);
        return [i.x, i.y, i.rot].map((v) => +v.toFixed(2));
      };
    /* measured from the middle of the walls, where the first one starts at 0, 2.25 */
    expect(at('B24')).toEqual([12, 14.25, 0]);
    expect(at('SB36')).toEqual([42, 14.25, 0]);
    expect(at('W2430')).toEqual([12, 8.25, 0]);
    expect(at('LSB36')).toEqual([102, 20.25, 90]);
    expect(at('B18')).toEqual([108, 47.25, 90]);
    expect(at('DW24')).toEqual([72, 14.25, 0]);
    expect(item(b, 'B18').over.hinge).toBe('L');
    expect(item(b, 'WF342').over).toMatchObject({ w: 2.5, d: 24, h: 34.5, z: 0 });
    expect(b.items).toHaveLength(8);
  });
  it('makes drawn walls that meet, and the window in its wall', () => {
    const b = build(page());
    expect(b.room.free).toBe(true);
    expect(b.room.pts.every((q) => q.open)).toBe(true);
    expect(
      b.drawn.map(({ ax, ay, bx, by, t }) => [ax, ay, bx, by, t].map((v) => +v.toFixed(2))),
    ).toEqual([
      [0, 0, 122.25, 0, 4.5],
      [122.25, 0, 122.25, 97.75, 4.5],
    ]);
    const w = item(b, 'WIN36');
    expect([w.x, w.y, w.rot].map((v) => +v.toFixed(2))).toEqual([42, 0, 0]);
    expect(w.over).toMatchObject({ w: 36, d: 4.5, z: 38 });
  });
  it('says what is not on the page, not in the catalog or not found', () => {
    const t = says(build(page()));
    expect(t).toContain('"XX99" is written');
    expect(t).toContain('BF335 is not in the catalog. WF342 is used, cut to 2.5".');
    expect(t).toContain('Is this a window or a door?');
    expect(t).toContain('The height is not on this page. 96" is used.');
    expect(t).toContain('DISHWASHER');
  });
  it('makes a door of it when the user says so', () => {
    const r = read(page());
    r.openings[0].kind = 'door';
    expect(item(buildLines(r, kit), 'DOOR32').over).toMatchObject({ w: 36, h: 80, z: 0 });
  });
  it('leaves out what the user leaves out, and takes a corrected code', () => {
    const r = read(page());
    r.items.find((i) => i.code === 'B24').use = false;
    r.items.find((i) => i.code === 'SB36').code = 'nothing 1';
    const b = buildLines(r, kit);
    expect(item(b, 'B24')).toBeUndefined();
    expect(b.marks.filter((m) => m.level === 'ask')).toHaveLength(1);
  });
  it('reads the same kitchen from a page of any size, turned any way', async () => {
    const flat = (p) => {
        const L = planFromLines(p, kit);
        return [
          L.items.map((i) => i.code || i.kind).sort(),
          L.walls.length,
          L.windows.map((w) => w.w),
          L.lost,
        ];
      },
      want = flat(page()),
      rots = (p) =>
        Object.fromEntries(planFromLines(p, kit).items.map((i) => [i.code || i.kind, i.rot])),
      upright = rots(page());
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 3 }),
        fc.double({ min: 0.8, max: 6, noNaN: true }),
        (turn, scale) => {
          expect(flat(page(turn, scale))).toEqual(want);
          for (const [k, rot] of Object.entries(rots(page(turn, scale))))
            expect(rot, k).toBe((upright[k] + 90 * turn) % 360);
        },
      ),
    );
  });
  it('is not for a page without cabinets to scale, or without walls', () => {
    const p = page();
    expect(planFromLines({ shapes: [], texts: p.texts }, kit)).toBeNull();
    expect(planFromLines({ shapes: p.shapes, texts: [] }, kit)).toBeNull();
    expect(planFromLines({ shapes: p.shapes.slice(3), texts: p.texts }, kit)).toBeNull();
  });
});

describe('the outlines in a page', () => {
  const OPS = {
      save: 1,
      restore: 2,
      transform: 3,
      constructPath: 4,
      stroke: 5,
      closeStroke: 6,
      fillStroke: 7,
      eoFillStroke: 8,
      closeFillStroke: 9,
      fill: 10,
    },
    box = [0, 0, 0, 1, 10, 0, 1, 10, 5, 1, 0, 5, 4],
    run = (...steps) =>
      shapesOf({
        fn: steps.map((q) => q[0]),
        args: steps.map((q) => q[1]),
        OPS,
        base: [1, 0, 0, -1, 0, 100],
      });
  it('follows how the page is moved and turned', () => {
    const got = run(
      [OPS.save, null],
      [OPS.transform, [2, 0, 0, 2, 10, 20]],
      [OPS.constructPath, [OPS.stroke, [box], null]],
      [OPS.restore, null],
      [OPS.constructPath, [OPS.stroke, [box], null]],
    );
    expect(got.map((q) => q.pts[2])).toEqual([
      [30, 70],
      [10, 95],
    ]);
  });
  it('leaves out open lines, curves and areas without a line around them', () => {
    expect(run([OPS.constructPath, [OPS.fill, [box], null]])).toEqual([]);
    expect(
      run([OPS.constructPath, [OPS.stroke, [[0, 0, 0, 1, 10, 0, 1, 10, 5, 1, 0, 5]], null]]),
    ).toEqual([]);
    const round = [0, 0, 0, 2, 1, 1, 2, 2, 10, 0, 1, 10, 5, 1, 0, 5, 4];
    expect(run([OPS.constructPath, [OPS.stroke, [round], null]])).toEqual([]);
  });
});
