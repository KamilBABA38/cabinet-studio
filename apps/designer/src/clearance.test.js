import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  findWarnings,
  mergeWarnings,
  openings,
  warningItem,
  warningsOf,
  warningText,
} from './clearance.js';
import { fronts, K, put, BIG, room, list, inch, say, left } from './clearance.testkit.js';
import { cosd, sind, toWorld } from './geometry.js';

describe('fronts that open', () => {
  it('knows how far appliances open', () => {
    expect(openings({ type: 'dish', w: 24, h: 34.5, d: 24 })[0].out).toBe(27);
    expect(openings({ type: 'range', w: 30, h: 36, d: 26 })[0].out).toBe(21);
    expect(openings({ type: 'fridge', w: 36, h: 70, d: 30 })).toHaveLength(3);
  });
  it('takes a drawer as the depth of its cabinet less 3 inches', () => {
    const i = put('drawerbase', 'a', 0, 0);
    expect(openings(i, fronts(i))).toEqual([{ x: 0, y: 4.5, w: 24, h: 30, out: 21 }]);
  });
  it('leaves out fronts that do not open', () => {
    const i = put('sink', 'a', 0, 0);
    expect(openings(i, fronts(i)).every((f) => f.hinge)).toBe(true);
  });
});

describe('corners', () => {
  it('warns once when two runs meet without a filler', () => {
    expect(say([put('base', 'A', 24, 0), left('base', 'B', 24)])).toEqual([
      'A and B hit each other when they open. A filler between them gives room.',
    ]);
  });
  it('is quiet when a 3 inch filler gives room on both sides', () => {
    expect(
      say([
        put('filler', 'F', 24, 0),
        put('base', 'A', 27, 0),
        left('filler', 'G', 24),
        left('base', 'B', 27),
      ]),
    ).toEqual([]);
  });
  it('is quiet around a corner cabinet', () => {
    expect(
      say([
        put('corner', 'C', 0, 0),
        put('drawerbase', 'A', 36, 0),
        left('dish', 'D', 36),
        put('wallcorner', 'E', 0, 0),
        put('wall', 'W', 24, 0),
        left('wall', 'X', 24),
      ]),
    ).toEqual([]);
  });
  it('is quiet at a blind corner with fillers, and warns without', () => {
    expect(say([put('blind', 'A', 6, 0), left('filler', 'F', 24), left('base', 'B', 27)])).toEqual(
      [],
    );
    expect(say([put('blind', 'A', 0, 0), left('base', 'B', 24)])[0]).toMatch(/^A cannot open/);
  });
  it('warns when a drawer hits a range or refrigerator around the corner', () => {
    expect(say([put('drawerbase', 'A', 26, 0), left('range', 'R', 24)])[0]).toMatch(
      /^(A and R|R and A) hit/,
    );
    expect(say([put('drawerbase', 'A', 30, 0), left('fridge', 'R', 24)])[0]).toMatch(
      /^(A and R|R and A) hit/,
    );
  });
  it('warns about wall cabinets that meet without a corner cabinet, apart from the base ones', () => {
    expect(
      list([
        put('wall', 'W', 12, 0),
        left('wall', 'X', 12),
        put('corner', 'C', 0, 0),
        put('base', 'A', 36, 0),
      ]).map((w) => w.k),
    ).toEqual(['hit']);
  });
  it('gives the same answer in a corner that is turned', () => {
    for (const r of [30, 45, 160]) {
      const turn = (i) => {
          const [x, y] = [i.x * cosd(r) - i.y * sind(r), i.x * sind(r) + i.y * cosd(r)];
          return { ...i, x: x + 200, y: y + 200, rot: (i.rot + r) % 360 };
        },
        hit = [put('base', 'A', 24, 0), left('base', 'B', 24)],
        ok = [put('corner', 'C', 0, 0), put('base', 'A', 36, 0), left('dish', 'B', 36)];
      expect(list(hit.map(turn)).map((w) => w.k)).toEqual(['hit']);
      expect(list(ok.map(turn))).toEqual([]);
    }
  });
  it('warns when drawers cross in a wide angled corner, and not with a filler there', () => {
    /* two runs that meet at 135 degrees, fronts touching at (100, 24) */
    const A = put('drawerbase', 'A', 76, 0),
      b = put('drawerbase', 'B', 0, 0, 45),
      move = (i, dx) => ({ ...i, x: i.x + dx[0], y: i.y + dx[1] }),
      from = toWorld(b, -12, 12),
      B = move(b, [100 - from[0], 24 - from[1]]);
    expect(say([A, B])).toEqual(['A and B hit each other when both are open.']);
    const F = put('filler', 'F', 100, 0),
      wide = move(B, [3 * cosd(45), 3 * sind(45)]);
    expect(say([A, F, wide])).toEqual([]);
  });
});

describe('something in front', () => {
  it('measures a narrow walkway and names the island', () => {
    const items = [put('base', 'A', 100, 0), put('base', 'I', 100, 55.5)];
    expect(say(items)).toEqual(['Only 31.5" between A and the island. You set 36" as the least.']);
    const [w] = list(items);
    expect([w.p, w.q]).toEqual([
      [112, 24],
      [112, 55.5],
    ]);
    expect(warningItem(w)).toBe('A');
  });
  it('names the island also when only the island has a front there', () => {
    const [w] = list([put('corner', 'C', 100, 0), put('base', 'I', 150, 79.5, 180)]);
    expect(warningText(w, (id) => id, inch)).toMatch(/^Only 31.5" between C and the island/);
    expect(warningItem(w)).toBe('C');
  });
  it('gives one warning for a walkway with fronts on both sides', () => {
    const items = [
      put('base', 'A', 100, 0),
      put('range', 'R', 124, 0),
      put('base', 'B', 154, 0),
      put('base', 'I', 140, 80, 180),
      put('base', 'J', 164, 80, 180),
    ];
    expect(say(items)).toEqual(['Only 30" between R and the island. You set 36" as the least.']);
    const all = findWarnings(room(items), K);
    expect(warningsOf(all, 'B').map((w) => w.d)).toEqual([32]);
    expect(warningsOf(all, 'nothing')).toEqual([]);
  });
  it('gives two warnings for the two sides of an island', () => {
    const items = [
      left('base', 'A', 100),
      put('base', 'I', 50, 100),
      put('base', 'B', 126, 100, 90),
    ];
    /* B stands against its own wall */
    const walls = [{ id: 'w', ax: 128.25, ay: 0, bx: 128.25, by: 300, t: 4.5 }];
    expect(list(items, { walls }).map((w) => w.d)).toEqual([26, 28]);
  });
  it('uses the limit of the user', () => {
    const items = [put('base', 'A', 100, 0), put('base', 'I', 100, 64)];
    expect(list(items)).toEqual([]);
    expect(list(items, {}, { walk: 42 })).toHaveLength(1);
    expect(list(items, {}, { walk: 40 })).toEqual([]);
  });
  it('says when a front cannot open', () => {
    expect(say([put('dish', 'D', 100, 0), put('base', 'I', 100, 49)])).toEqual([
      'Only 25" between D and the island. You set 36" as the least. D cannot open all the way.',
    ]);
    expect(say([put('dish', 'D', 100, 0), put('base', 'I', 100, 49)], {}, { walk: 20 })).toEqual([
      'D cannot open all the way: the island is only 25" away.',
    ]);
    expect(say([put('base', 'A', 100, 0), put('base', 'I', 100, 25)])).toEqual([
      'A cannot open: the island is right in front of it.',
    ]);
  });
  it('measures to a wall, also an inner and a half wall', () => {
    const wall = (h) => ({
        walls: [{ id: 'w', ax: 50, ay: 56.25, bx: 200, by: 56.25, t: 4.5, h }],
      }),
      text = 'Only 30" between A and the wall. You set 36" as the least.';
    expect(say([put('base', 'A', 100, 0)], wall(null))).toEqual([text]);
    expect(say([put('base', 'A', 100, 0)], wall(42))).toEqual([text]);
    expect(say([put('base', 'A', 100, 0)], { room: { w: 200, d: 54, h: 96 } })).toEqual([text]);
  });
  it('does not take an opening or an open side for a wall', () => {
    const wall = { walls: [{ id: 'w', ax: 50, ay: 56.25, bx: 200, by: 56.25, t: 4.5 }] },
      o = put('opening', 'O', 88, 54);
    expect(say([put('base', 'A', 100, 0), o], wall)).toEqual([]);
    const pts = [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 50, open: true },
      { x: 0, y: 50 },
    ];
    expect(say([put('base', 'A', 100, 0)], { room: { ...BIG, pts } })).toEqual([]);
  });
  it('measures the shortest way to an island that is turned', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -35, max: 35 }), fc.integer({ min: 28, max: 34 }), (r, d) => {
        const i = put('base', 'I', 0, 0, (r + 360) % 360, { w: 60 }),
          /* its nearest corner is d in front of the front, near the middle */
          c = r > 0 ? toWorld(i, -30, -12) : toWorld(i, 30, -12),
          I = { ...i, x: i.x + 112 - c[0], y: i.y + 24 + d - c[1] },
          w = list([put('base', 'A', 100, 0), I])[0];
        return r === 0 || Math.abs(w.d - d) < 0.01;
      }),
    );
  });
});

describe('no false alarms', () => {
  it('is quiet in a straight run, also with deeper neighbours', () => {
    expect(
      say([
        put('panel', 'P', 99.25, 0),
        put('base', 'A', 100, 0),
        put('range', 'R', 124, 0),
        put('dish', 'D', 154, 0),
        put('fridge', 'F', 178, 0),
        put('micro', 'M', 124, 0),
        put('wall', 'W', 94, 0),
      ]),
    ).toEqual([]);
  });
  it('is quiet beside a straight wall and in a corner of the room', () => {
    expect(say([put('base', 'A', 0, 0), put('wall', 'W', 0, 0)])).toEqual([]);
    expect(say([put('drawerbase', 'A', 376, 0)])).toEqual([]);
  });
  it('is quiet when a deeper appliance on the next wall sticks out a little', () => {
    const run = [put('filler', 'F', 24, 0), put('base', 'A', 27, 0), left('filler', 'G', 24)];
    for (const t of ['range', 'fridge'])
      expect(say([...run, left('dish', 'D', 27), put(t, 'R', 51, 0)])).toEqual([]);
  });
  it('is quiet about wall cabinets above base cabinets', () => {
    expect(
      say([put('wall', 'W', 100, 0), put('base', 'A', 100, 0), put('wall', 'U', 100, 40)]),
    ).toEqual([]);
  });
  it('is quiet about moldings, panels, countertop pieces and windows', () => {
    expect(
      say([
        put('base', 'A', 100, 0),
        put('molding', 'M', 90, 24),
        put('top', 'T', 100, 24),
        put('decor', 'D', 100, 24),
        put('window', 'N', 100, -4.5),
      ]),
    ).toEqual([]);
  });
  it('leaves items that overlap to the red marking', () => {
    expect(say([put('base', 'A', 100, 0), put('base', 'B', 110, 6)])).toEqual([]);
  });
  it('warns when a wall beside a drawer leans into its way', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 124, y: 0 },
      { x: 90, y: 100 },
      { x: 0, y: 100 },
    ];
    const at = put('drawerbase', 'A', 91, 0);
    expect(say([at], { room: { ...BIG, pts } })).toEqual(['A hits the wall when it opens.']);
  });
});

describe('a wood hood above a range', () => {
  const kitchen = (z, o) => ({
      room: { w: 200, d: 200, h: 96 },
      walls: [],
      items: [
        { id: 'r', type: 'range', x: 60, y: 13, z: 0, w: 36, h: 36, d: 26, rot: 0 },
        { id: 'h', type: 'hood', hood: 'box', x: 60, y: 11, z, w: 36, h: 30, d: 22, rot: 0, ...o },
      ],
    }),
    low = (P) =>
      mergeWarnings(
        findWarnings(P, {
          fronts: () => [],
          quads: (i) => [
            [
              [i.x - i.w / 2, i.y - i.d / 2],
              [i.x + i.w / 2, i.y - i.d / 2],
              [i.x + i.w / 2, i.y + i.d / 2],
              [i.x - i.w / 2, i.y + i.d / 2],
            ],
          ],
          corner: () => false,
        }),
      ).filter((w) => w.k === 'low');

  it('is too low below 30 inches', () => {
    expect(low(kitchen(66))).toEqual([]);
    const [w] = low(kitchen(60));
    expect(w).toMatchObject({ a: 'h', b: 'r', d: 24 });
    expect(warningItem(w)).toBe('h');
    expect(
      warningText(
        w,
        (id) => id,
        (v) => `${v}"`,
      ),
    ).toMatch(/^h hangs 24" above r\. Wood .* at least 30"/);
  });

  it('says nothing about a steel hood or one that hangs elsewhere', () => {
    expect(low(kitchen(60, { hood: undefined }))).toEqual([]);
    expect(low(kitchen(60, { x: 120 }))).toEqual([]);
  });
});
