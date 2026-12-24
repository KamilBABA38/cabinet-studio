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
import { cosd, sind, toWorld } from './geometry.js';

/* ----- A small stand-in for core.js ----- */
const LEG = { corner: 24, wallcorner: 12 };
const fronts = (i) => {
  const two = (k, y, h) =>
    i.w <= 22
      ? [{ k, x: 0, y, w: i.w, h, hinge: i.hinge ?? 'L' }]
      : [
          { k, x: 0, y, w: i.w / 2, h, hinge: 'L' },
          { k, x: i.w / 2, y, w: i.w / 2, h, hinge: 'R' },
        ];
  if (i.type === 'base')
    return [{ k: 'drawer', x: 0, y: 27.75, w: i.w, h: 6.75 }, ...two('door', 4.5, 23.25)];
  if (i.type === 'drawerbase') return [{ k: 'drawer', x: 0, y: 4.5, w: i.w, h: 30 }];
  if (i.type === 'sink')
    return [{ k: 'false', x: 0, y: 27.75, w: i.w, h: 6.75 }, ...two('door', 4.5, 23.25)];
  if (i.type === 'blind')
    return [
      { k: 'blank', x: 0, y: 4.5, w: i.w - 15, h: 30 },
      { k: 'drawer', x: i.w - 15, y: 27.75, w: 15, h: 6.75 },
      { k: 'door', x: i.w - 15, y: 4.5, w: 15, h: 23.25, hinge: 'L' },
    ];
  if (i.type === 'wall') return two('door', 0, i.h);
  if (i.type === 'decor') return [{ k: 'blankx', x: 0, y: 0, w: i.w, h: i.h }];
  if (i.type === 'filler' || i.type === 'panel')
    return [{ k: 'blank', x: 0, y: 0, w: i.w, h: i.h }];
  return [];
};
const quads = (i) => {
  const w = i.w / 2,
    d = i.d / 2,
    l = LEG[i.type];
  return (
    l
      ? [
          [-w, -d, w, -d + l],
          [-w, -d + l, -w + l, d],
        ]
      : [[-w, -d, w, d]]
  ).map(([a, b, c, e]) =>
    [
      [a, b],
      [c, b],
      [c, e],
      [a, e],
    ].map((q) => toWorld(i, ...q)),
  );
};
const K = { fronts, quads, corner: (i) => i.type in LEG };
const SIZE = {
  base: [24, 34.5, 24, 0],
  drawerbase: [24, 34.5, 24, 0],
  sink: [36, 34.5, 24, 0],
  blind: [36, 34.5, 24, 0],
  corner: [36, 34.5, 36, 0],
  filler: [3, 34.5, 24, 0],
  panel: [0.75, 84, 24, 0],
  decor: [23.5, 29.25, 0.75, 4.75],
  wall: [30, 30, 12, 54],
  wallcorner: [24, 30, 24, 54],
  range: [30, 36, 26, 0],
  dish: [24, 34.5, 24, 0],
  fridge: [36, 70, 30, 0],
  micro: [30, 16.5, 16, 52.5],
  top: [48, 1.5, 25.5, 34.5],
  molding: [96, 4, 1, 0],
  opening: [48, 80, 4.5, 0],
  window: [36, 42, 4.5, 38],
};
/* An item with its back left corner at (x, y), turned around that corner */
const put = (type, id, x, y, rot = 0, o = {}) => {
  const [w, h, d, z] = SIZE[type],
    i = { id, type, w, h, d, z, rot, ...o };
  return {
    ...i,
    x: x + (i.w / 2) * cosd(rot) - (i.d / 2) * sind(rot),
    y: y + (i.w / 2) * sind(rot) + (i.d / 2) * cosd(rot),
  };
};
const BIG = { w: 400, d: 400, h: 96 };
const room = (items, o = {}) => ({ room: BIG, walls: [], items, ...o });
const list = (items, o, k) => mergeWarnings(findWarnings(room(items, o), { ...K, ...k }));
const inch = (v) => String(Math.round(v * 100) / 100) + '"';
const say = (items, o, k) => list(items, o, k).map((w) => warningText(w, (id) => id, inch));
/* Along the left wall: the back left corner of an item that starts y from the back wall */
const left = (type, id, y, o = {}) => put(type, id, 0, y + (o.w ?? SIZE[type][0]), 270, o);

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

it('checks a kitchen with 60 items well below 10 ms', () => {
  const items = [];
  for (let n = 0; n < 15; n++) {
    items.push(put('base', 'a' + n, 36 + n * 24, 0), put('wall', 'w' + n, 36 + n * 30, 0));
    items.push(left('base', 'b' + n, 36 + n * 24), put('base', 'i' + n, 60 + n * 24, 54));
  }
  const P = room(items, { room: { w: 600, d: 600, h: 96 } });
  /* the best of many runs: other programs and tests that run at the same time do not count */
  let ms = Infinity;
  for (let n = 0; n < 40; n++) {
    const t = performance.now();
    mergeWarnings(findWarnings(P, K));
    ms = Math.min(ms, performance.now() - t);
  }
  expect(ms).toBeLessThan(10);
});
