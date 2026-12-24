import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { areaOf, connect, inTheWay, minus, REACH, sentence, union, within } from './connect.js';
import { toWorld } from './geometry.js';

const quad = (x, y, w, d, rot = 0) =>
  [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map((q) => toWorld({ x, y, rot }, ...q));
/* A countertop of w by d. (x, y): the back left corner as seen from its front; free: a separate piece */
function run(id, x, y, w, d, rot = 0, { top = 36, th = 1.5, free = false } = {}) {
  const [cx, cy] = toWorld({ x, y, rot }, w / 2, d / 2),
    poly = quad(cx, cy, w, d, rot),
    side = (k, sure) => ({ a: poly[k], b: poly[(k + 1) % 4], sure });
  return {
    ids: [id],
    items: [
      {
        poly,
        ends: free
          ? [0, 1, 2, 3].map((k) => side(k, k % 2 === (w >= d ? 1 : 0)))
          : [side(1, true), side(3, true)],
      },
    ],
    top,
    th,
  };
}
const feet = (rows) => rows.flatMap((r) => r.items).reduce((s, i) => s + areaOf([i.poly]), 0);
const one = (...rows) => {
  const { parts, why } = connect(rows);
  expect(why).toBeNull();
  expect(parts).toHaveLength(1);
  return parts[0];
};
const size = (rings) => {
  const X = rings.flat().map((q) => q[0]),
    Y = rings.flat().map((q) => q[1]);
  return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)].map(
    (v) => Math.round(v * 100) / 100,
  );
};

describe('outlines', () => {
  it('count what overlaps once', async () => {
    const box = fc.record({
      x: fc.integer({ min: 0, max: 60 }),
      y: fc.integer({ min: 0, max: 60 }),
      w: fc.integer({ min: 4, max: 40 }),
      d: fc.integer({ min: 4, max: 40 }),
    });
    await fc.assert(
      fc.property(fc.array(box, { minLength: 1, maxLength: 5 }), (list) => {
        const polys = list.map((b) => quad(b.x + b.w / 2, b.y + b.d / 2, b.w, b.d));
        let n = 0;
        for (let x = 0; x < 100; x++)
          for (let y = 0; y < 100; y++) if (polys.some((p) => within(p, [x + 0.5, y + 0.5]))) n++;
        expect(areaOf(union(polys))).toBeCloseTo(n, 3);
        expect(areaOf(minus(polys, polys.slice(1))) + areaOf(union(polys.slice(1)))).toBeCloseTo(
          n,
          3,
        );
      }),
      { numRuns: 60 },
    );
  });
  it('have a hole where there is none of them', () => {
    const rings = union([
      quad(50, 5, 100, 10),
      quad(50, 95, 100, 10),
      quad(5, 50, 10, 100),
      quad(95, 50, 10, 100),
    ]);
    expect(rings).toHaveLength(2);
    expect(areaOf(rings)).toBeCloseTo(3600, 6);
  });
});

describe('connected countertops', () => {
  it('go over a gap in a straight line', () => {
    const p = one(run('a', 0, 0, 48, 25.5), run('b', 72, 0, 36, 25.5));
    expect(p.rings).toHaveLength(1);
    expect(p.rings[0]).toHaveLength(4);
    expect(size(p.rings)).toEqual([0, 0, 108, 25.5]);
    expect(size(p.fills)).toEqual([48, 0, 72, 25.5]);
    expect(p.area).toBeCloseTo(108 * 25.5, 6);
  });
  it('fill the corner of an L, however far each of them reaches into it', () => {
    /* walls: y = 0 at the back and x = 120 on the right */
    for (const [end, start] of [
      [90, 30],
      [94.5, 25.5],
      [90, 0],
      [90, 3],
      [117, 28],
      [120, 30],
      [100, 10],
    ]) {
      const p = one(run('a', 0, 0, end, 25.5), run('b', 120, start, 96 - start, 25.5, 90));
      expect(p.rings, `${end} ${start}`).toHaveLength(1);
      expect(p.rings[0]).toHaveLength(6);
      expect(size(p.rings)).toEqual([0, 0, 120, 96]);
      expect(p.area).toBeCloseTo(120 * 25.5 + 70.5 * 25.5, 4);
    }
  });
  it('fill an L of separate pieces, which can lie either way', () => {
    const p = one(
      run('a', 0, 0, 90, 25, 0, { free: true }),
      run('b', 95, 30, 25, 60, 0, { free: true }),
    );
    expect(size(p.rings)).toEqual([0, 0, 120, 90]);
    expect(p.area).toBeCloseTo(120 * 25 + 65 * 25, 6);
  });
  it('fill a corner of 135 degrees between their front and back lines', () => {
    const p = one(run('a', 0, 0, 80, 25), run('b', 120, 20, 60, 25, 45));
    expect(p.rings).toHaveLength(1);
    expect(p.rings[0]).toHaveLength(6);
    /* the wall turns at (100, 0) */
    expect(p.rings[0].some(([x, y]) => Math.hypot(x - 100, y) < 0.01)).toBe(true);
  });
  it('join an island with what stands beside it, in depth of the smaller one', () => {
    const p = one(run('a', 0, 0, 60, 36), run('b', 72, 6, 40, 24));
    expect(size(p.fills)).toEqual([60, 6, 72, 30]);
    expect(p.area).toBeCloseTo(60 * 36 + 52 * 24, 6);
  });
  it('count pieces that overlap once, and need no filling when they touch', () => {
    const over = one(
      run('a', 0, 0, 60, 25, 0, { free: true }),
      run('b', 50, 0, 60, 25, 0, { free: true }),
    );
    expect(over.area).toBeCloseTo(110 * 25, 6);
    expect(over.fills).toEqual([]);
    const next = one(run('a', 0, 0, 60, 25), run('b', 60, 0, 30, 25));
    expect(next.fills).toEqual([]);
    expect(next.rings[0]).toHaveLength(4);
  });
  it('are the same in a kitchen that is turned, and nothing is counted twice', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 359 }),
        fc.integer({ min: 20, max: 60 }),
        fc.integer({ min: 0, max: 40 }),
        fc.integer({ min: 0, max: 40 }),
        (rot, w, g, h) => {
          const at = (x, y) => toWorld({ x: 200, y: 300, rot }, x, y),
            rows = [
              run('a', ...at(0, 0), w, 25.5, rot),
              run('b', ...at(w + g + 25.5, h), 60, 25.5, (rot + 90) % 360),
            ],
            p = one(...rows);
          expect(p.rings).toHaveLength(1);
          expect(p.area).toBeCloseTo((w + g + 25.5) * 25.5 + (h + 60 - 25.5) * 25.5, 2);
          expect(p.area).toBeCloseTo(feet(rows) + areaOf(p.fills), 2);
        },
      ),
    );
  });
  it('take in what stands in the gap', () => {
    const { parts } = connect(
      [run('a', 0, 0, 48, 25.5), run('b', 78, 0, 36, 25.5)],
      [run('dw', 51, 0, 24, 25.5), run('far', 0, 200, 60, 25.5)],
    );
    expect(parts[0].rows.flatMap((r) => r.ids).sort()).toEqual(['a', 'b', 'dw']);
    expect(parts[0].area).toBeCloseTo(114 * 25.5, 6);
    expect(areaOf(parts[0].fills)).toBeCloseTo(6 * 25.5, 6);
  });
  it('make one piece of three', () => {
    const p = one(
      run('a', 0, 0, 40, 25.5),
      run('c', 120, 30, 60, 25.5, 90),
      run('b', 50, 0, 40, 25.5),
    );
    expect(size(p.rings)).toEqual([0, 0, 120, 90]);
  });
  it('say why they cannot be one', () => {
    const fmt = (v) => `${v}"`,
      why = (a, b, blocked) => sentence(connect([a, b], [], blocked).why, fmt),
      a = run('a', 0, 0, 48, 25.5);
    expect(why(a, run('b', 60, 0, 48, 25.5, 0, { top: 42 }))).toContain('not at the same height');
    expect(why(a, run('b', 60, 0, 48, 25.5, 0, { th: 2 }))).toContain('not equally thick');
    expect(why(a, run('b', 48 + REACH + 1, 0, 48, 25.5))).toBe(
      'They are too far apart: 49". The most is 48".',
    );
    expect(why(a, run('b', 60, 70, 48, 25.5))).toContain('not in line');
    expect(why(a, run('b', 0, 200, 48, 25.5))).toContain('too far apart');
    const range = [{ name: 'The range', quads: [quad(63, 12, 30, 25)] }],
      blocked = (shapes) => inTheWay(shapes, range);
    expect(why(a, run('b', 78, 0, 48, 25.5), blocked)).toBe('The range stands between them.');
    /* a neighbour of the gap is not in the way */
    expect(why(run('x', 0, 0, 30, 25.5), run('b', 100, 100, 48, 25.5), blocked)).toContain('line');
    const { parts } = connect([a, run('b', 200, 0, 48, 25.5)]);
    expect(parts).toHaveLength(2);
  });
});
