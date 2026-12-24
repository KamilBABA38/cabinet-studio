import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { EDGES, edgeProfile, edgeStrips } from './edges.js';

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
