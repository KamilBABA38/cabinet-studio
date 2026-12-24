import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { faces, inside, outline, toWorld } from './geometry.js';
import { mirrored } from './mirror.js';

const isCorner = (i) => i.type === 'corner';
const project = (more = {}) => ({
  room: { w: 156, d: 150, h: 96 },
  items: [],
  walls: [],
  notes: [],
  ...more,
});
/* Where the corners of an item are, without their order */
const place = (i) =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
    .map(([a, b]) => toWorld(i, (a * i.w) / 2, (b * i.d) / 2).map((v) => Math.round(v * 1e3) + 0))
    .sort((p, q) => p[0] - q[0] || p[1] - q[1]);

describe('a design in the mirror', () => {
  it('puts a cabinet of the left wall on the right wall, with its hinge on the other side', () => {
    const i = { id: 'a', type: 'base', x: 12, y: 40, w: 18, d: 24, rot: 270, hinge: 'L' };
    const [m] = mirrored(project({ items: [i] }), isCorner).items;
    expect(m).toEqual({ ...i, x: 144, rot: 90, hinge: 'R' });
  });
  it('turns a corner cabinet so that its back is in the other corner', () => {
    const i = { type: 'corner', x: 18, y: 18, w: 36, d: 36, rot: 0, hinge: 'L' },
      [m] = mirrored(project({ items: [i] }), isCorner).items;
    /* the back corner is at (-w / 2, -d / 2) of the item */
    expect(toWorld(i, -18, -18).map(Math.round)).toEqual([0, 0]);
    expect(toWorld(m, -18, -18).map(Math.round)).toEqual([156, 0]);
    expect(m.hinge).toBe('R');
  });
  it('knows that a cabinet without a hinge side opens on the left', () => {
    const i = { src: 'cab', type: 'base', x: 30, y: 12, w: 18, d: 24, rot: 0 };
    expect(mirrored(project({ items: [i] }), isCorner).items[0].hinge).toBe('R');
    const door = { type: 'door', x: 30, y: 0, w: 32, d: 4.5, rot: 0 };
    expect(mirrored(project({ items: [door] }), isCorner).items[0].hinge).toBe('R');
  });
  it('exchanges the left and right sides of countertops and moldings', () => {
    const items = [
      { type: 'base', x: 1, y: 1, w: 1, d: 1, rot: 0, ct: { l: 3, f: 2 } },
      { type: 'molding', x: 1, y: 1, w: 1, d: 1, rot: 0, tl: 45, tr: 0 },
      { type: 'molding', x: 1, y: 1, w: 1, d: 1, rot: 0, rl: 12, rr: 0, cut: { r: -5, rl: 4 } },
    ];
    const m = mirrored(project({ items }), isCorner).items;
    expect(m[0].ct).toEqual({ r: 3, f: 2 });
    expect([m[1].tl, m[1].tr]).toEqual([0, 45]);
    expect([m[2].rl, m[2].rr, m[2].cut]).toEqual([0, 12, { l: -5, rr: 4 }]);
  });
  it('keeps an upright molding on its cabinet, at the other end', () => {
    const m = {
        id: 'm',
        type: 'molding',
        code: 'SM8',
        x: 9,
        y: 4,
        rot: 90,
        on: ['c:0'],
        side: 'as',
      },
      turn = (two) =>
        mirrored(
          project({ items: [m] }),
          () => false,
          () => two,
        ).items[0];
    expect(turn(false)).toMatchObject({ on: ['c:0'], side: 'bs' });
    /* the fronts of an L-shaped corner cabinet change places */
    expect(turn(true).on).toEqual(['c:1']);
  });
  it('keeps a dimension line on the same side of what it measures', () => {
    const n = { k: 'dim', x: 10, y: 20, x2: 50, y2: 20, o: 8 };
    expect(mirrored(project({ notes: [n] }), isCorner).notes[0]).toEqual({
      ...n,
      x: 146,
      x2: 106,
      o: -8,
    });
  });
  it('mirrors a room with an open side', () => {
    const pts = [
        { x: 0, y: 0 },
        { x: 156, y: 0, open: true },
        { x: 156, y: 100 },
        { x: 80, y: 150 },
        { x: 0, y: 150 },
      ],
      P = project({ room: { w: 156, d: 150, h: 96, pts } }),
      m = mirrored(P, isCorner),
      open = faces(m).filter((f) => f.open);
    expect(open).toHaveLength(1);
    expect([open[0].a.x, open[0].b.x]).toEqual([0, 0]);
    expect(m.room.pts[0]).toMatchObject({ x: 0, y: 0 });
    expect(inside(outline(m.room), 5, 140)).toBe(false);
    expect(inside(outline(P.room), 151, 140)).toBe(false);
  });
  it('keeps the fronts without a toe kick, also on an L-shaped corner cabinet', () => {
    const items = [
        { id: 'l', type: 'corner', x: 18, y: 18, w: 36, d: 36, rot: 0, bare: ['toe:0', 'crown:1'] },
        { id: 'b', type: 'base', x: 60, y: 12, w: 24, d: 24, rot: 0, bare: ['toe:0'] },
      ],
      m = mirrored(project({ items }), isCorner, (id) => id === 'l');
    expect(m.items.map((i) => i.bare)).toEqual([['toe:1', 'crown:0'], ['toe:0']]);
  });
  it('is the same design again after two times', async () => {
    const at = fc.integer({ min: 0, max: 6000 }).map((n) => n / 40),
      size = fc.integer({ min: 1, max: 60 });
    const items = fc.array(
      fc.record({
        type: fc.constantFrom('base', 'corner', 'wall'),
        x: at,
        y: at,
        w: size,
        d: size,
        rot: fc.integer({ min: 0, max: 359 }),
        hinge: fc.constantFrom('L', 'R'),
      }),
      { maxLength: 5 },
    );
    const walls = fc.array(fc.record({ id: fc.nat(9), ax: at, ay: at, bx: at, by: at }), {
      maxLength: 3,
    });
    await fc.assert(
      fc.property(items, walls, (items, walls) => {
        const P = project({ items, walls }),
          once = mirrored(P, isCorner),
          twice = mirrored(once, isCorner);
        expect(twice.walls).toEqual(P.walls);
        items.forEach((i, k) => {
          expect(twice.items[k].hinge).toBe(i.hinge);
          expect(place(twice.items[k])).toEqual(place(i));
          expect(place(once.items[k])).toEqual(
            place(i)
              .map(([x, y]) => [156000 - x, y])
              .sort((p, q) => p[0] - q[0] || p[1] - q[1]),
          );
        });
      }),
    );
  });
});
