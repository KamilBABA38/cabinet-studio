import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { toWorld } from './geometry.js';
import { copies, inBox, moveAll, movers, sizeOf, starts, toggled, touching } from './group.js';

const cab = (id, x, y, o = {}) => ({
  id,
  type: 'base',
  w: 24,
  h: 34.5,
  d: 24,
  x,
  y,
  z: 0,
  rot: 0,
  ...o,
});
const quads = (i) => [
  [
    [-i.w / 2, -i.d / 2],
    [i.w / 2, -i.d / 2],
    [i.w / 2, i.d / 2],
    [-i.w / 2, i.d / 2],
  ].map((q) => toWorld(i, ...q)),
];
const ids = (list) => list.map((i) => i.id).sort();
const isOpening = (i) => i.type === 'window';

describe('selecting', () => {
  it('adds an item, and takes it out the second time', () => {
    expect(toggled(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggled(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('takes everything a box touches, drawn from any corner', () => {
    const square = [
      [10, 10],
      [20, 10],
      [20, 20],
      [10, 20],
    ];
    expect(inBox([square], [0, 0], [11, 11])).toBe(true);
    expect(inBox([square], [30, 30], [19, 19])).toBe(true);
    expect(inBox([square], [0, 0], [9, 30])).toBe(false);
  });
});

describe('moving', () => {
  it('leaves windows in their wall and following moldings to their cabinets', () => {
    const items = [
      cab('a', 0, 0),
      cab('w', 0, 0, { type: 'window' }),
      cab('m', 0, 0, { type: 'molding', on: ['a:0'] }),
      cab('free', 0, 0, { type: 'molding' }),
    ];
    expect(ids(movers(items, isOpening))).toEqual(['a', 'free']);
  });

  it('keeps the space between items and never turns them, however often a drag moves them', async () => {
    const inch = fc.integer({ min: -4800, max: 4800 }).map((n) => n / 16),
      item = fc.record({ x: inch, y: inch, rot: fc.integer({ min: 0, max: 359 }) });
    await fc.assert(
      fc.property(
        fc.array(item, { minLength: 2, maxLength: 12 }),
        fc.array(fc.tuple(inch, inch), { minLength: 1, maxLength: 20 }),
        (list, steps) => {
          const items = list.map((i) => ({ ...i })),
            from = starts(items);
          for (const [dx, dy] of steps) moveAll(from, dx, dy);
          const [dx, dy] = steps.at(-1);
          items.forEach((i, k) => {
            expect(i).toEqual({ ...list[k], x: list[k].x + dx, y: list[k].y + dy });
            expect(i.x - items[0].x).toBe(list[k].x - list[0].x);
            expect(i.y - items[0].y).toBe(list[k].y - list[0].y);
          });
        },
      ),
    );
  });

  it('measures the space a group takes', () => {
    expect(
      sizeOf([
        [
          [0, 0],
          [10, 5],
        ],
        [
          [30, -5],
          [40, 0],
        ],
      ]),
    ).toEqual({ w: 40, d: 10 });
  });
});

describe('copying', () => {
  it('lets a copied molding follow the copied cabinets', () => {
    let n = 0;
    const list = copies(
      [cab('a', 0, 0), { id: 'm', type: 'molding', on: ['a:0', 'b:0'] }],
      () => 'n' + n++,
    );
    expect(list.map((i) => i.id)).toEqual(['n0', 'n1']);
    expect(list[1].on).toEqual(['n0:0']);
  });

  it('does not copy a molding without its cabinets', () => {
    expect(copies([{ id: 'm', type: 'molding', on: ['b:0'] }], () => 'n')).toEqual([]);
  });
});

describe('copies of connected countertops', () => {
  it('are connected to each other and not to the originals', () => {
    let n = 0;
    const list = copies(
      [{ id: 'a', join: 'j' }, { id: 'b', join: 'j' }, { id: 'c', join: 'k' }, { id: 'd' }],
      () => `n${n++}`,
    );
    expect(list[0].join).toBe(list[1].join);
    expect(new Set(['j', 'k', list[0].join, list[2].join]).size).toBe(4);
    expect(list[3]).not.toHaveProperty('join');
  });
});

describe('touching cabinets', () => {
  it('takes the whole row, also around a corner, and nothing across a gap', () => {
    const items = [
      cab('a', 12, 12),
      cab('b', 36, 12),
      cab('c', 60, 12),
      cab('left', 12, 36, { rot: 270 }),
      cab('far', 90, 12),
    ];
    expect(ids(touching(items, items[1], quads))).toEqual(['a', 'b', 'c', 'left']);
  });

  it('does not count cabinets that meet at a corner only', () => {
    const items = [cab('a', 12, 12), cab('b', 36, 36)];
    expect(ids(touching(items, items[0], quads))).toEqual(['a']);
  });

  it('takes both sides of an island at any angle, with its own countertop', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 359 }), (rot) => {
        const c = Math.cos((rot * Math.PI) / 180),
          s = Math.sin((rot * Math.PI) / 180),
          at = (id, x, y, o) => cab(id, 100 + x * c - y * s, 100 + x * s + y * c, { rot, ...o }),
          items = [
            at('front', 0, 0),
            at('next', 24, 0),
            at('back', 0, -24, { rot: rot + 180 }),
            at('top', 12, -12, { type: 'top', w: 51, d: 51, h: 1.5, z: 34.5 }),
            at('stool', 0, 40),
          ];
        expect(ids(touching(items, items[0], quads))).toEqual(['back', 'front', 'next', 'top']);
      }),
    );
  });

  it('keeps wall cabinets apart from base cabinets, also next to a pantry', () => {
    const up = { type: 'wall', z: 54, h: 30, d: 12 },
      items = [
        cab('base', 12, 12),
        cab('pantry', 36, 12, { type: 'tall', h: 84 }),
        cab('wall', 12, 6, up),
        cab('wall2', -12, 6, up),
      ];
    expect(ids(touching(items, items[0], quads))).toEqual(['base', 'pantry']);
    expect(ids(touching(items, items[2], quads))).toEqual(['wall', 'wall2']);
    expect(ids(touching(items, items[1], quads))).toEqual(['base', 'pantry']);
  });

  it('finds thin panels', () => {
    const items = [cab('a', 12, 12), cab('p', 24.375, 12, { type: 'panel', w: 0.75 })];
    expect(ids(touching(items, items[0], quads))).toEqual(['a', 'p']);
    expect(ids(touching(items, items[1], quads))).toEqual(['a', 'p']);
  });
});
