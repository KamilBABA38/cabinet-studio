import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { moved, nextTo, wallGaps } from './gaps.js';
import { faces } from './geometry.js';

const room = (more = {}) => ({ room: { w: 156, d: 150, h: 96 }, walls: [], ...more });
const cab = (o = {}) => ({ id: 'a', w: 30, d: 24, h: 34.5, z: 0, x: 60, y: 12, rot: 0, ...o });

describe('gaps to the walls', () => {
  it('are seen from the front of the cabinet, at every wall', () => {
    const F = faces(room());
    expect(wallGaps(cab(), F)).toEqual({ l: 45, r: 81, b: 0, f: 126 });
    /* on the left wall, the back wall of the room is on its right side */
    const left = wallGaps(cab({ x: 12, y: 40, rot: 270 }), F);
    expect([left.l, left.r, left.b, left.f].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([
      95, 25, 0, 132,
    ]);
    const island = wallGaps(cab({ x: 75, y: 86, rot: 180 }), F);
    expect([island.l, island.r, island.b, island.f].map(Math.round)).toEqual([66, 60, 52, 74]);
  });
  it('and the size of the item together are the size of the room', async () => {
    const F = faces(room()),
      place = fc.integer({ min: 25, max: 125 });
    await fc.assert(
      fc.property(place, place, fc.constantFrom(0, 90, 180, 270), (x, y, rot) => {
        const i = cab({ x, y, rot }),
          g = wallGaps(i, F),
          [across, deep] = rot % 180 ? [150, 156] : [156, 150];
        expect(g.l + i.w + g.r).toBeCloseTo(across, 6);
        expect(g.b + i.d + g.f).toBeCloseTo(deep, 6);
      }),
    );
  });
  it('are as typed after the item moved', async () => {
    const F = faces(room());
    await fc.assert(
      fc.property(
        fc.constantFrom('l', 'r', 'b', 'f'),
        fc.constantFrom(0, 90, 180, 270),
        fc.integer({ min: 0, max: 90 }),
        (k, rot, want) => {
          const i = cab({ x: 78, y: 75, rot }),
            q = { ...i, ...moved(i, k, wallGaps(i, F)[k], want) };
          expect(wallGaps(q, F)[k]).toBeCloseTo(want, 6);
        },
      ),
    );
  });
  it('stop at a wall inside the room, but not at one that is lower than the cabinet', () => {
    const wall = { id: 'w', ax: 100, ay: 0, bx: 100, by: 60, t: 4 },
      gap = (h, z) => wallGaps(cab({ z }), faces(room({ walls: [{ ...wall, h }] }))).r;
    expect(gap(96, 0)).toBeCloseTo(23, 6);
    expect(gap(40, 54)).toBeCloseTo(81, 6);
  });
  it('are null on a side that is open', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 156, y: 0, open: true },
      { x: 156, y: 150 },
      { x: 0, y: 150 },
    ];
    expect(wallGaps(cab(), faces({ room: { w: 156, d: 150, h: 96, pts }, walls: [] })).r).toBe(
      null,
    );
  });
  it('of a window are measured along its wall', () => {
    const i = { id: 'w', type: 'window', w: 30, d: 4.5, h: 36, z: 42, x: 60, y: -2.25, rot: 0 };
    expect(wallGaps(i, faces(room()), true)).toEqual({ l: 45, r: 81, b: null, f: null });
  });
});

describe('what stands next to an item', () => {
  it('is the nearest one on each side, and nothing behind or in front of it', () => {
    const near = cab({ id: 'n', x: 100 }),
      list = [cab({ id: 'far', x: 140 }), near, cab({ id: 'front', x: 90, y: 70 })],
      q = nextTo(cab(), list);
    expect(q.r).toEqual({ i: near, gap: 10 });
    expect(q.l).toBeNull();
    /* seen from the other side, left is right */
    expect(nextTo(cab({ rot: 180 }), list).l.gap).toBeCloseTo(10, 6);
  });
  it('can touch it', () => {
    expect(nextTo(cab(), [cab({ id: 'n', x: 30 })]).l.gap).toBe(0);
  });
});
