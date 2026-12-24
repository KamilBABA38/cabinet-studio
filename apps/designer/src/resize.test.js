import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { toWorld } from './geometry.js';
import { SIZE, cutSides, outward, pulled } from './resize.js';

const panel = { x: 50, y: 30, z: 0, w: 1.5, h: 96, d: 24, rot: 0 };

describe('dragging the sides of a panel', () => {
  it('leaves the thickness of the board alone', () => {
    expect(cutSides(panel, { w: 1.5, h: 96, d: 24 }, 'lrbf')).toEqual(['b', 'f']);
    /* a filler that was cut narrow can be made wider again */
    expect(cutSides({ ...panel, w: 1 }, { w: 3, h: 42, d: 0.75 }, 'lrbf')).toEqual(['l', 'r']);
    expect(cutSides(panel, undefined, 'lrtz')).toEqual(['t', 'z']);
  });
  it('keeps the other side in its place, whichever way the item is turned', async () => {
    const middle = { l: [1, 0], r: [-1, 0], b: [0, 1], f: [0, -1] },
      side = (i, [a, b]) => toWorld(i, (a * i.w) / 2, (b * i.d) / 2);
    await fc.assert(
      fc.property(
        fc.constantFrom('l', 'r', 'b', 'f'),
        fc.integer({ min: 0, max: 359 }),
        fc.double({ min: -20, max: 20, noNaN: true }),
        (k, rot, by) => {
          const i = { ...panel, w: 12, rot },
            [p, q] = [i, { ...i, ...pulled(i, k, by) }].map((o) => side(o, middle[k]));
          expect(q[0]).toBeCloseTo(p[0], 6);
          expect(q[1]).toBeCloseTo(p[1], 6);
        },
      ),
    );
  });
  it('follows the pointer in quarter inches, and is even with a cabinet when it is close', () => {
    expect(pulled(panel, 'f', 3.1).d).toBe(27);
    expect(pulled(panel, 'f', 3.1, { at: [3.05, 9] }).d).toBeCloseTo(27.05);
    expect(pulled(panel, 'f', 3.6, { at: [3.05] }).d).toBe(27.5);
  });
  it('stops at the wall and never disappears', () => {
    expect(pulled(panel, 'f', 30, { most: 10 }).d).toBe(34);
    for (const k of 'bftz') expect(pulled(panel, k, -500)[SIZE[k]]).toBe(0.5);
  });
  it('keeps the bottom when its top moves, and the other way round', () => {
    const top = { ...panel, ...pulled(panel, 't', -12) },
      low = { ...panel, ...pulled(panel, 'z', -4.5) };
    expect([top.z, top.h]).toEqual([0, 84]);
    expect([low.z, low.z + low.h]).toEqual([4.5, 96]);
  });
  it('knows the way of the pointer on the plan and on an elevation', () => {
    expect(outward({ rot: 90 }, 'r', 0, 5)).toBeCloseTo(5);
    expect(outward({ rot: 90 }, 'f', -5, 0)).toBeCloseTo(5);
    expect(outward({ rot: 90 }, 'r', 5, 0, true)).toBe(5);
    expect(outward({ rot: 0 }, 't', 0, -5, true)).toBe(5);
  });
});
