import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { cosd, faces, sind } from './geometry.js';
import { barTop, joint, nearestEnd, standAt } from './waterfall.js';

/* the right end of a countertop that is turned by rot around (0, 0) */
const end = (rot, len = 25.5, at = 40) => {
  const n = [cosd(rot), sind(rot)],
    u = [-n[1], n[0]],
    p = (s) => [n[0] * at + u[0] * s, n[1] * at + u[1] * s];
  return { a: p(-len / 2), b: p(len / 2), n, rot, top: 36, th: 1.5 };
};
const turn = fc.integer({ min: 0, max: 359 });

describe('a waterfall side', () => {
  it('covers the whole end and joins it, at any angle and thickness', async () => {
    await fc.assert(
      fc.property(turn, fc.double({ min: 0.75, max: 4, noNaN: true }), (rot, w) => {
        const e = end(rot),
          f = { w, ...standAt(e, w) },
          j = joint(f, [e]);
        expect(f.d).toBeCloseTo(25.5, 6);
        expect(f.z + f.h).toBe(36);
        expect(j.side).toBe(1);
        expect(j.z0).toBeCloseTo(-12.75, 6);
        expect(j.z1).toBeCloseTo(12.75, 6);
      }),
    );
  });
  it('also joins the other end, with its outside on the other side', () => {
    const e = { ...end(180), rot: 0 },
      f = { w: 1.5, ...standAt(e, 1.5) };
    expect(joint(f, [end(0), e])).toMatchObject({ side: -1, end: e });
    expect(f.x).toBeCloseTo(-40.75, 6);
  });
  it('keeps its own width and lines up with a corner of the countertop', () => {
    const e = end(0),
      f = { w: 1.5, ...standAt(e, 1.5, 12, [41, 5]) };
    expect(f.y).toBeCloseTo(6.75, 6);
    expect(joint(f, [e])).toMatchObject({ z0: -6, z1: 6 });
  });
  it('does not join from a distance, at another height or when it is turned', () => {
    const e = end(0),
      f = { w: 1.5, ...standAt(e, 1.5) };
    expect(joint({ ...f, x: f.x + 1 }, [e])).toBeNull();
    expect(joint({ ...f, h: 30 }, [e])).toBeNull();
    expect(joint({ ...f, rot: 90 }, [e])).toBeNull();
    expect(joint({ ...f, y: f.y + 40 }, [e])).toBeNull();
  });
  it('is drawn to the nearest end within reach', () => {
    const E = [end(0), end(180)];
    expect(nearestEnd([44, 3], E, 8)).toBe(E[0]);
    expect(nearestEnd([-38, 3], E, 8)).toBe(E[1]);
    expect(nearestEnd([0, 0], E, 8)).toBeNull();
  });
});

describe('the bar top on a low wall', () => {
  const room = { w: 200, d: 200, h: 96 };
  it('stands out on each side as far as it was set, at any angle of the wall', async () => {
    await fc.assert(
      fc.property(turn, (rot) => {
        const w = {
            id: 'w',
            ax: 100,
            ay: 100,
            bx: 100 + 60 * cosd(rot),
            by: 100 + 60 * sind(rot),
            t: 4.5,
            h: 42,
            cap: { a: 10, b: 2, e: 1 },
          },
          F = faces({ room, walls: [w], items: [] }),
          [a, b] = ['w:a', 'w:b'].map((k) => F.find((f) => f.key === k)),
          top = barTop(w, a, () => 1, 1.5),
          out = (f) => (top.x - f.a.x) * f.n[0] + (top.y - f.a.y) * f.n[1] + top.d / 2;
        expect(top).toMatchObject({ type: 'top', z: 42, h: 1.5 });
        expect(top.w).toBeCloseTo(62, 5);
        expect(top.d).toBeCloseTo(16.5, 6);
        expect(out(a)).toBeCloseTo(10, 5);
        expect(out(b)).toBeCloseTo(2, 5);
      }),
    );
  });
  it('goes further only at the end where it is asked to', () => {
    const w = {
        id: 'w',
        ax: 50,
        ay: 80,
        bx: 110,
        by: 80,
        t: 4.5,
        h: 42,
        cap: { a: 6, b: 6, e: 1 },
      },
      a = faces({ room, walls: [w], items: [] }).find((f) => f.key === 'w:a'),
      top = barTop(w, a, (e) => (e === 'b' ? 5 : 0), 1.5);
    expect([top.x - top.w / 2, top.x + top.w / 2]).toEqual([50, 115]);
  });
});
