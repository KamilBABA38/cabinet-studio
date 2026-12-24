import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { EDGES, edgeProfile, edgeSides, edgeStrips } from './edges.js';

const kind = fc.constantFrom(...Object.keys(EDGES)),
  thick = fc.double({ min: 0.25, max: 6, noNaN: true });

describe('countertop edges', () => {
  it('go from the top to the bottom and never past the outer line', async () => {
    await fc.assert(
      fc.property(kind, thick, (k, th) => {
        const p = edgeProfile(k, th);
        expect(p[0][1]).toBeCloseTo(0, 9);
        expect(p.at(-1)[1]).toBeCloseTo(th, 9);
        expect(Math.min(...p.map((q) => q[0]))).toBeCloseTo(0, 9);
        for (const [n, q] of p.slice(1).entries())
          expect(q[1]).toBeGreaterThanOrEqual(p[n][1] - 1e-9);
      }),
    );
  });
  it('have a surface that faces outwards or up, or down under a full bullnose', async () => {
    await fc.assert(
      fc.property(kind, thick, (k, th) => {
        for (const { n, m } of edgeStrips(edgeProfile(k, th)))
          for (const q of [n, m]) {
            expect(Math.hypot(...q)).toBeCloseTo(1, 9);
            expect(q[0]).toBeGreaterThan(-1e-9);
            if (k !== 'full') expect(q[1]).toBeGreaterThan(-1e-9);
          }
      }),
    );
  });
  it('are round where they should be, and sharp at a bevel', () => {
    const round = edgeStrips(edgeProfile('full', 1.5)),
      bevel = edgeStrips(edgeProfile('bevel', 1.5));
    expect(round[3].m).toEqual(round[4].n);
    expect(bevel[0].m).not.toEqual(bevel[1].n);
    expect(bevel[1].n[0]).toBeCloseTo(1, 9);
    /* half of the thickness further in, at the top and at the bottom */
    expect(edgeProfile('full', 1.5)[0][0]).toBeCloseTo(0.75, 9);
    expect(edgeProfile('full', 1.5).at(-1)[0]).toBeCloseTo(0.75, 9);
  });
});

describe('the sides of a countertop', () => {
  /* 40 x 25; the outline goes around so that the front, y = 25, runs from right to left */
  const p = [
      [0, 0],
      [40, 0],
      [40, 25],
      [0, 25],
    ],
    /* against the clock as the 3D view wants it: n points outwards */
    front = (list) =>
      list.filter((q) => Math.abs(q.a[1] - 25) < 1e-6 && Math.abs(q.b[1] - 25) < 1e-6);

  it('keep their shape where nothing stands, also when another countertop covers a part', () => {
    /* another countertop stands in front of the first 12.3 inches */
    const open = (x, y) => y > 25 && x > 12.3,
      list = front(edgeSides(p, open, true));
    expect(list.map((q) => q.open)).toEqual([true, true, false]);
    expect(list[0].b[0]).toBeCloseTo(12.3, 3);
    /* the side without length looks to the open part */
    expect(list[1].a).toEqual(list[1].b);
    expect(list[1].n[0]).toBeCloseTo(1, 9);
    expect(edgeSides(p, open)).toHaveLength(4);
  });

  it('are never cut when they are open or covered as a whole', () => {
    for (const v of [true, false]) expect(edgeSides(p, () => v, true)).toHaveLength(4);
  });

  it('always go around the whole outline', async () => {
    await fc.assert(
      fc.property(fc.double({ min: 1, max: 39, noNaN: true }), fc.boolean(), (at, left) => {
        const list = edgeSides(p, (x) => x < at === left, true);
        list.forEach((q, i) => expect(q.b).toEqual(list[(i + 1) % list.length].a));
        const long = list.reduce((s, q) => s + Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), 0);
        expect(long).toBeCloseTo(130, 6);
      }),
    );
  });
});
