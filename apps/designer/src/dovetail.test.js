import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BOARD, pins, reach, side, tails } from './dovetail.js';

const area = (p) =>
  Math.abs(
    p.reduce((s, a, i) => {
      const b = p[(i + 1) % p.length];
      return s + a[0] * b[1] - b[0] * a[1];
    }, 0),
  ) / 2;

describe('the corners of a drawer box', () => {
  const sizes = [
    fc.double({ min: 6, max: 30, noNaN: true }),
    fc.double({ min: 1.5, max: 14, noNaN: true }),
  ];
  it('fit together: tails and pins fill the side, without a gap or an overlap', async () => {
    await fc.assert(
      fc.property(...sizes, (len, h) => {
        const all = [side(len, h), ...pins(len, h)].reduce((s, p) => s + area(p), 0);
        expect(all).toBeCloseTo(len * h, 6);
      }),
    );
  });
  it('hold: every tail is wider at the end than at its root', async () => {
    await fc.assert(
      fc.property(sizes[1], (h) => {
        for (const q of tails(h)) {
          expect(q.r1 - q.r0).toBeGreaterThan(0.2);
          expect(q.e1 - q.e0).toBeGreaterThan(q.r1 - q.r0 + 0.05);
        }
      }),
    );
  });
  it('have about one tail an inch and stay inside the board', () => {
    expect(tails(4)).toHaveLength(4);
    for (const [s, y] of [...side(21, 4), ...pins(21, 4).flat()]) {
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(21);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(4);
      expect(s > BOARD + 1e-9 && s < 21 - BOARD - 1e-9).toBe(false);
    }
  });
});

describe('drawers that are pulled out', () => {
  const stack = [0, 10, 20].map((y) => ({ k: 'drawer', x: 0, y, w: 18, h: 10 }));
  it('come out like stairs when they are above each other', () => {
    const [low, mid, top] = [0, 1, 2].map((n) => reach(stack, [0, 1, 2], n));
    expect(low).toBeGreaterThan(mid + 3);
    expect(mid).toBeGreaterThan(top + 3);
    expect(top).toBeGreaterThanOrEqual(5);
  });
  it('come out the whole way when they are alone or side by side', () => {
    const two = [0, 18].map((x) => ({ k: 'drawer', x, y: 27, w: 18, h: 7 }));
    expect(reach(two, [0, 1], 0)).toBe(reach(two, [0, 1], 1));
    expect(reach(stack, [2], 2)).toBe(reach(stack, [0], 0));
  });
});
