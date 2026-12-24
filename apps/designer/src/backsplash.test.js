import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { backsplash, splashArea, stripOutline } from './backsplash.js';
import * as G from './geometry.js';

/* ----- A small stand-in for core.js: what stands in the room, and its countertops ----- */
const LEG = 24,
  HANG = 1.5,
  THICK = 1.5;
let n = 0;
const item = (type, x, y, w, d, o) => ({
  id: String(n++),
  type,
  x,
  y,
  w,
  d,
  h: 34.5,
  z: 0,
  rot: 0,
  ...o,
});
const COUNTER = ['base', 'corner', 'sink', 'top'];
const local = (i) => {
  const w = i.w / 2,
    d = i.d / 2,
    e = i.type === 'top' ? 0 : HANG;
  if (i.type === 'corner') {
    const a = -w + LEG + e;
    return [
      [-w, -d],
      [w, -d],
      [w, a],
      [a, a],
      [a, d],
      [-w, d],
    ];
  }
  return [
    [-w, -d],
    [w, -d],
    [w, d + e],
    [-w, d + e],
  ];
};
/* A project in the shape that core.js hands over */
function kitchen(
  style,
  items,
  { room = { w: 144, d: 120, h: 96 }, walls = [], thick = THICK } = {},
) {
  const P = { room, walls, items },
    F = G.faces(P),
    cover = (i) =>
      i.type !== 'top' &&
      items.find(
        (q) =>
          q.type === 'top' &&
          Math.abs(q.z - i.z - i.h) <= 2 &&
          G.inside(
            local(q).map((c) => {
              const [x, y] = G.toWorld(q, ...c);
              return { x, y };
            }),
            i.x,
            i.y,
          ),
      );
  return {
    style,
    faces: F,
    thick,
    opens: (f) =>
      items.filter(
        (i) => ['window', 'door'].includes(i.type) && [f.key, f.twin].includes(G.hostOf(i, F)?.key),
      ),
    items: items.map((i) => {
      const c = cover(i),
        own = COUNTER.includes(i.type) && !c;
      return {
        ...i,
        mat: i.cmat ?? 'quartz',
        corner: i.type === 'corner',
        upper: i.z >= 36 && !['window', 'door'].includes(i.type),
        work: c ? c.z + c.h : own ? i.z + i.h + (i.type === 'top' ? 0 : thick) : null,
        top: own ? local(i).map((q) => G.toWorld(i, ...q)) : null,
      };
    }),
  };
}
const area = (...a) => splashArea(backsplash(kitchen(...a)));
const base = (x, w = 36, o) => item('base', x + w / 2, 12, w, 24, o),
  upper = (x, w = 36, z = 54, o) => item('wall', x + w / 2, 6, w, 12, { z, h: 30, ...o }),
  range = (x, o) => item('range', x + 15, 13, 30, 26, { h: 36, ...o }),
  hood = (x, z = 66) => item('hood', x + 15, 10, 30, 20, { z, h: 30 }),
  windowAt = (x, w, z, h = 36) => item('window', x, -2.25, w, 4.5, { z, h }),
  door = (x, w = 32) => item('door', x, -2.25, w, 4.5, { h: 80 }),
  top = (x, y, w, d, o) => item('top', x, y, w, d, { z: 34.5, h: 1.5, ...o });
/* On the left wall: s inches down from the top left corner of the plan */
const leftWall = (s, w = 36) => item('base', 12, s + w / 2, w, 24, { rot: 270 });

/* An L kitchen: a 36" corner cabinet in the top left corner, 36" + range + 36" along the top wall and
   36" down the left wall, with a hood over the range */
const corner = () => item('corner', 18, 18, 36, 36);
const L = () => [corner(), base(36), range(72), base(102), leftWall(36), hood(72)];

describe('tile', () => {
  it('goes from the countertop to 54", or up to the wall cabinets', () => {
    expect(area('subway', [base(0)])).toBeCloseTo((36 * 18) / 144);
    expect(area('subway', [base(0), upper(0, 36, 51)])).toBeCloseTo((36 * 15) / 144);
    expect(area('subway', [base(0), upper(0, 18, 51)])).toBeCloseTo((18 * 15 + 18 * 18) / 144);
  });

  it('covers an L kitchen with a range and a hood', () => {
    /* Worked out by hand. Top wall: 36 + 36 + 36 = 108" x 18" and 30" x 30" behind the range (from
       36" up to the hood at 66"). Left wall: 36 + 36 = 72" x 18". 1944 + 900 + 1296 = 4140 sq in. */
    expect(area('subway', L())).toBeCloseTo(4140 / 144);
    expect(4140 / 144).toBe(28.75);
  });

  it('goes on behind the stone between two connected countertops', () => {
    const gap = top(48, 12.75, 24, 25.5);
    expect(area('subway', [base(0), base(60), { ...gap, fill: true }])).toBeCloseTo(
      (96 * 18) / 144,
    );
    /* a separate piece over nothing has none, as before */
    expect(area('subway', [base(0), base(60), gap])).toBeCloseTo((72 * 18) / 144);
    expect(area('4in', [base(0), base(60), { ...gap, fill: true }])).toBeCloseTo((96 * 4) / 144);
  });

  it('leaves out windows and doors with their casing', () => {
    /* a 30" window with its sill at 44": 36" wide with casing, tile up to 42.8" */
    expect(area('subway', [base(0, 60), windowAt(30, 30, 44)])).toBeCloseTo(
      (24 * 18 + 36 * 6.8) / 144,
    );
    expect(area('subway', [base(0, 60), door(60)])).toBeCloseTo((41 * 18) / 144);
    /* a window down to the countertop leaves nothing below it */
    expect(area('subway', [base(0, 60), windowAt(30, 30, 36)])).toBeCloseTo((24 * 18) / 144);
  });

  it('goes into a blind corner, where the other run meets the wall with its side', () => {
    /* the end of the top run stands against the first 24" of the left wall, 25.5" with its overhang */
    expect(area('slab', [base(0), leftWall(24)])).toBeCloseTo(((36 + 60) * 18) / 144);
    /* up to the wall cabinet there, whose side also covers 12" of the top wall */
    const low = item('wall', 6, 12, 24, 12, { z: 51, h: 30, rot: 270 });
    expect(area('slab', [base(0), leftWall(24), low])).toBeCloseTo(
      (12 * 15 + 24 * 18 + 24 * 15 + 36 * 18) / 144,
    );
    /* a run that ends at a side wall has nothing on that wall */
    expect(area('slab', [base(0)])).toBeCloseTo((36 * 18) / 144);
    expect(area('slab', [base(0), leftWall(60)])).toBeCloseTo(((36 + 36) * 18) / 144);
  });

  it('closes the small gaps that fillers leave, in a corner and between cabinets', () => {
    expect(area('slab', [base(1.5), base(40)])).toBeCloseTo((76 * 18) / 144);
    expect(area('slab', [base(1.5), leftWall(26)])).toBeCloseTo(((37.5 + 62) * 18) / 144);
    /* not where something tall stands, and not a real opening */
    const tall = item('panel', 37, 12, 2, 24, { h: 84 });
    expect(area('slab', [base(0), tall, base(38)])).toBeCloseTo((72 * 18) / 144);
    expect(area('slab', [base(10), base(56)])).toBeCloseTo((72 * 18) / 144);
  });

  it('counts nothing for an island', () => {
    const island = [item('base', 72, 70, 36, 24), item('base', 108, 70, 36, 24)];
    expect(area('subway', island)).toBe(0);
    expect(area('subway', [...L(), ...island])).toBeCloseTo(28.75);
  });

  it('stands behind cabinets under a separate countertop piece', () => {
    expect(area('subway', [base(0), top(18, 12.75, 36, 25.5)])).toBeCloseTo((36 * 18) / 144);
    /* a thicker piece hides the first inches */
    expect(area('subway', [base(0), top(18, 12.75, 36, 25.5, { h: 3 })])).toBeCloseTo(
      (36 * 16.5) / 144,
    );
  });

  it('never counts the same wall twice', () => {
    expect(area('subway', [base(0), base(0), base(18)])).toBeCloseTo((54 * 18) / 144);
  });

  it('ends where the wall ends, also at the top of a half wall', () => {
    const walls = [{ id: 'w', ax: 40, ay: 60, bx: 80, by: 60, t: 4.5, h: 42 }],
      k = (x) => kitchen('subway', [item('base', x, 74.25, 36, 24)], { walls });
    expect(splashArea(backsplash(k(60)))).toBeCloseTo((36 * 6) / 144);
    expect(splashArea(backsplash(k(76)))).toBeCloseTo((22 * 6) / 144);
  });

  it('does not stand on an open side', () => {
    const pts = [
      { x: 0, y: 0, open: true },
      { x: 144, y: 0 },
      { x: 144, y: 120 },
      { x: 0, y: 120 },
    ];
    expect(area('subway', [base(0)], { room: { w: 144, d: 120, h: 96, pts } })).toBe(0);
    expect(area('4in', [base(0)], { room: { w: 144, d: 120, h: 96, pts } })).toBe(0);
  });

  it('is the same at full height in the material of the countertop, and nothing for none', () => {
    expect(area('slab', L())).toBeCloseTo(28.75);
    expect(area('none', L())).toBe(0);
  });
});

describe('4" strip', () => {
  const of = (...a) => backsplash(kitchen('4in', ...a));

  it('runs along both walls of an L kitchen, but not behind the range', () => {
    /* By hand: top wall 36 + 36 + 36, left wall 36 + 36, so 180" x 4" = 720 sq in = 5 sq ft */
    expect(area('4in', L())).toBeCloseTo(5);
    const list = of(L());
    expect(list.map((p) => [p.key, p.a, p.b, p.y0, p.y1])).toEqual([
      ['s0', 0, 72, 36, 40],
      ['s0', 102, 138, 36, 40],
      ['s3', 48, 120, 36, 40],
    ]);
  });

  it('is mitred where two strips meet in a corner', () => {
    const [a, b, c] = of(L());
    expect([a.ma, a.mb]).toEqual([expect.closeTo(1.5), 0]);
    expect([b.ma, b.mb]).toEqual([0, 0]);
    expect([c.ma, c.mb]).toEqual([0, expect.closeTo(1.5)]);
    expect(stripOutline(c, THICK)).toEqual([
      [48, 0],
      [120, 0],
      [expect.closeTo(118.5), 1.5],
      [48, 1.5],
    ]);
  });

  it('is as thick as the countertop, but at most 1 1/2"', () => {
    const p = { a: 0, b: 10, ma: 0, mb: 0 };
    expect(stripOutline(p, 0.75)[2]).toEqual([10, 0.75]);
    expect(stripOutline(p, 4)[2]).toEqual([10, 1.5]);
  });

  it('runs on through a blind corner, but not up a side wall', () => {
    /* the end of the top run fills the first 25.5" of the left wall */
    expect(area('4in', [base(0), leftWall(24)])).toBeCloseTo(((36 + 60) * 4) / 144);
    expect(area('4in', [base(0)])).toBeCloseTo((36 * 4) / 144);
    /* the run on the left wall is somewhere else */
    expect(area('4in', [base(0), leftWall(60)])).toBeCloseTo(((36 + 36) * 4) / 144);
  });

  it('is left out at doors and at windows that go lower', () => {
    expect(area('4in', [base(0, 60), door(60)])).toBeCloseTo((41 * 4) / 144);
    expect(area('4in', [base(0, 60), windowAt(30, 30, 38)])).toBeCloseTo((24 * 4) / 144);
    expect(area('4in', [base(0, 60), windowAt(30, 30, 44)])).toBeCloseTo((60 * 4) / 144);
    /* the sill of a window right above it takes some of its height */
    expect(area('4in', [base(0, 60), windowAt(30, 30, 40)])).toBeCloseTo((24 * 4 + 36 * 2.8) / 144);
  });

  it('is left out behind what stands on the countertop', () => {
    expect(area('4in', [base(0), item('ctd', 6, 6, 12, 12, { z: 36, h: 18 })])).toBeCloseTo(
      (24 * 4) / 144,
    );
  });

  it('follows the size and height of the countertop', () => {
    const wide = (i, l, r) => {
      const k = kitchen('4in', [i]);
      k.items[0].top = [
        [i.x - i.w / 2 - l, 0],
        [i.x + i.w / 2 + r, 0],
        [i.x + i.w / 2 + r, 25.5],
        [i.x - i.w / 2 - l, 25.5],
      ];
      return splashArea(backsplash(k));
    };
    expect(wide(base(20), 2, 10)).toBeCloseTo((48 * 4) / 144);
    /* a countertop that hangs past the end of the wall */
    expect(wide(base(108), 0, 10)).toBeCloseTo((36 * 4) / 144);
    expect(of([base(0, 24, { h: 30 })])[0]).toMatchObject({ y0: 31.5, y1: 35.5 });
  });

  it('follows a separate countertop piece, also over an appliance or over nothing', () => {
    const piece = top(40, 12.75, 80, 25.5);
    expect(area('4in', [base(0), piece])).toBeCloseTo((80 * 4) / 144);
    /* not behind a range that the piece runs over */
    expect(area('4in', [base(0), range(36), piece])).toBeCloseTo((50 * 4) / 144);
    /* pulled away from the wall, and as an island */
    expect(area('4in', [top(40, 20, 80, 25.5)])).toBe(0);
    expect(area('4in', [item('base', 72, 70, 36, 24)])).toBe(0);
    /* two pieces that make an L: the short end of the first one is in the corner */
    expect(area('4in', [piece, top(12.75, 25.5 + 30, 60, 25.5, { rot: 270 })])).toBeCloseTo(
      ((80 + 85.5) * 4) / 144,
    );
  });

  it('has the material of the countertop it stands on', () => {
    const list = of([base(0), base(36, 36, { cmat: 'granite' }), base(72)]);
    expect(list.map((p) => [p.a, p.b, p.mat])).toEqual([
      [0, 36, 'quartz'],
      [36, 72, 'granite'],
      [72, 108, 'quartz'],
    ]);
  });
});

describe('walls at an angle', () => {
  /* the top left corner is cut off by a wall from (0, 60) to (80, 0): 100" long */
  const pts = [
      { x: 80, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 160 },
      { x: 0, y: 160 },
      { x: 0, y: 60 },
    ],
    room = { w: 200, d: 160, h: 96, pts },
    f = G.faces({ room, walls: [] })[4],
    on = (s, w, d, o) => {
      const [x, y] = G.at(f, s, d / 2);
      return item(o?.type ?? 'base', x, y, w, d, { rot: f.rot, ...o });
    };

  it('has the same square feet as on a straight wall', () => {
    expect(f.len).toBeCloseTo(100);
    const items = [on(50, 60, 24), on(35, 30, 12, { type: 'wall', z: 54, h: 30 })];
    expect(area('subway', items, { room })).toBeCloseTo((60 * 18) / 144);
    expect(area('4in', items, { room })).toBeCloseTo((60 * 4) / 144);
  });

  it('cuts strips at half the angle of the corner', () => {
    const list = backsplash(
        kitchen('4in', [on(80, 40, 24), item('base', 98, 12, 36, 24)], { room }),
      ),
      /* 143.13 degrees between the walls, so 36.87 / 2 on each side */
      cut = 1.5 * Math.tan((f.rot && ((360 - f.rot) * Math.PI) / 180) / 2);
    expect(list).toHaveLength(2);
    expect(list.find((p) => p.key === 's4').mb).toBeCloseTo(cut);
    expect(list.find((p) => p.key === 's0').ma).toBeCloseTo(cut);
    expect(cut).toBeCloseTo(0.5);
  });

  it('grows around a corner that points into the room', () => {
    const walls = [
        { id: 'p', ax: 60, ay: 60, bx: 120, by: 60, t: 4.5 },
        { id: 'q', ax: 120, ay: 60, bx: 120, by: 120, t: 4.5 },
      ],
      F = G.faces({ room: { w: 200, d: 160, h: 96 }, walls }),
      [p, q] = ['p:b', 'q:b'].map((key) => F.find((f) => f.key === key)),
      stand = (f, s) => {
        const [x, y] = G.at(f, s, 12);
        return item('base', x, y, 24, 24, { rot: f.rot });
      },
      list = backsplash(
        kitchen('4in', [stand(p, 12), stand(q, q.len - 12)], {
          room: { w: 200, d: 160, h: 96 },
          walls,
        }),
      );
    expect(list.map((s) => [s.key, s.ma, s.mb])).toEqual([
      ['p:b', expect.closeTo(-1.5), 0],
      ['q:b', 0, expect.closeTo(-1.5)],
    ]);
  });
});

describe('any row of cabinets', () => {
  const row = fc.array(
    fc.record({
      w: fc.integer({ min: 9, max: 48 }),
      type: fc.constantFrom('base', 'range', 'fridge'),
      up: fc.option(fc.integer({ min: 45, max: 66 }), { nil: null }),
    }),
    { minLength: 1, maxLength: 6 },
  );
  const build = (list) => {
    let x = 0;
    const items = [];
    for (const c of list) {
      items.push(
        item(c.type, x + c.w / 2, 12, c.w, 24, c.type === 'base' ? {} : { h: 36 }),
        ...(c.up ? [upper(x, c.w, c.up)] : []),
      );
      x += c.w;
    }
    return { items, w: Math.max(x, 24) + 10 };
  };

  it('is covered as a customer would measure it, one cabinet at a time', async () => {
    await fc.assert(
      fc.property(row, (list) => {
        const { items, w } = build(list),
          room = { w, d: 120, h: 96 },
          sum = (fn) => list.reduce((s, c) => s + fn(c), 0) / 144;
        expect(area('subway', items, { room })).toBeCloseTo(
          sum((c) => (c.type === 'fridge' ? 0 : c.w * ((c.up ?? 54) - 36))),
        );
        expect(area('4in', items, { room })).toBeCloseTo(
          sum((c) => (c.type === 'base' ? c.w * 4 : 0)),
        );
      }),
    );
  });

  it('never overlaps itself and stays on the wall', async () => {
    await fc.assert(
      fc.property(
        row,
        fc.constantFrom('subway', '4in'),
        fc.integer({ min: 0, max: 200 }),
        (list, style, at) => {
          const { items } = build(list),
            k = kitchen(style, [...items, windowAt(at, 30, 42)], {
              room: { w: 144, d: 120, h: 96 },
            });
          for (const f of k.faces) {
            const on = backsplash(k).filter((p) => p.key === f.key);
            on.forEach((p, j) => {
              expect(p.a).toBeGreaterThanOrEqual(j ? on[j - 1].b - 1e-6 : 0);
              expect(p.b).toBeGreaterThan(p.a);
              expect(p.b).toBeLessThanOrEqual(f.len);
              expect(p.y1).toBeGreaterThan(p.y0);
            });
          }
        },
      ),
    );
  });
});
