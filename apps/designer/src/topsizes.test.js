import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { inside, overlap, toWorld } from './geometry.js';
import { SIZES, dashes, placeSizes, quad, textHeight, textWidth, upright } from './topsizes.js';

/* A straight countertop of w by d with its back at y = 0 */
const top = (w, d, o = {}) => ({
  x: 0,
  y: 0,
  rot: 0,
  text: '78" × 25 1/2"',
  poly: [
    [-w / 2, 0],
    [w / 2, 0],
    [w / 2, d],
    [-w / 2, d],
  ],
  ...o,
});
const outlineOf = (p, s) => quad(s.x, s.y, textWidth(p.text, s.fs), textHeight(s.fs), s.rot);
const onPiece = (p, s) => {
  const shape = p.poly.map((q) => toWorld(p, ...q)).map(([x, y]) => ({ x, y }));
  return outlineOf(p, s).every(([x, y]) => inside(shape, x, y));
};

describe('direction of the text', () => {
  it('is read from below or from the right', () => {
    expect([0, 90, 180, 270, 30, 210, 135].map(upright)).toEqual([0, -90, 0, -90, 30, 30, -45]);
  });
});

describe('the place of a countertop size', () => {
  it('is the middle of an empty piece, in the largest letters', () => {
    const [s] = placeSizes([top(78, 25.5)]);
    expect(s).toMatchObject({ rot: 0, fs: SIZES[0] });
    expect(s.x).toBeCloseTo(0);
    expect(s.y).toBeCloseTo(12.75);
  });

  it('moves away from a cabinet code', () => {
    const p = top(78, 25.5),
      code = quad(0, 12.75, 12, 6),
      [s] = placeSizes([p], { taken: [code] });
    expect(overlap(outlineOf(p, s), code, 0)).toBe(false);
    expect(onPiece(p, s)).toBe(true);
  });

  it('uses a narrow strip between two rows of codes, in the largest letters', () => {
    const p = top(36, 25.5),
      taken = [quad(0, 5, 36, 10), quad(0, 19.6, 36, 11)],
      [s] = placeSizes([p], { taken });
    expect(s).toMatchObject({ rot: 0, fs: SIZES[0] });
    for (const q of taken) expect(overlap(outlineOf(p, s), q, 0)).toBe(false);
  });

  it('is written across a short piece', () => {
    const p = top(12, 25.5),
      [s] = placeSizes([p]);
    expect(s.rot).toBe(-90);
    expect(onPiece(p, s)).toBe(true);
  });

  it('crosses a strong line instead of covering it', () => {
    const p = top(36, 25.5),
      lines = dashes([-18, 12.75], [18, 12.75]),
      taken = [quad(0, 5, 12, 10), quad(0, 20.5, 12, 10)],
      [s] = placeSizes([p], { taken, lines });
    expect(lines).toHaveLength(12);
    expect(s.rot).toBe(-90);
    expect(onPiece(p, s)).toBe(true);
  });

  it('keeps off a wall cabinet, whose size it could seem to be', () => {
    const p = top(36, 25.5),
      wall = quad(0, 6, 36, 12),
      [s] = placeSizes([p], { busy: [wall] });
    expect(overlap(outlineOf(p, s), wall, 0)).toBe(false);
    expect(s).toMatchObject({ rot: 0, fs: SIZES[0] });
  });

  it('stands in front of a piece that has no free place', () => {
    const p = top(9, 25.5),
      taken = [quad(0, 12.75, 9, 25)],
      [s] = placeSizes([p], { taken });
    expect(s.y).toBeGreaterThan(25.5);
    expect(overlap(outlineOf(p, s), taken[0], 0)).toBe(false);
  });

  it('stays on the countertop of a corner cabinet, not on the floor in its corner', () => {
    const p = top(0, 0, {
        text: '36" × 36"',
        poly: [
          [-18, -18],
          [18, -18],
          [18, 7.5],
          [7.5, 7.5],
          [7.5, 18],
          [-18, 18],
        ],
      }),
      [s] = placeSizes([p], { taken: [quad(-5, -5, 24, 24)] });
    expect(onPiece(p, s)).toBe(true);
  });

  it('keeps the sizes of two pieces apart', () => {
    const a = top(20, 25.5),
      b = top(20, 25.5, { x: 4 }),
      [s, t] = placeSizes([a, b]);
    expect(overlap(outlineOf(a, s), outlineOf(b, t), 0)).toBe(false);
  });

  it('never covers a code when there is a free strip, at any angle', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 30, max: 160 }),
        fc.integer({ min: 0, max: 359 }),
        fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { maxLength: 8 }),
        (w, rot, at) => {
          const p = top(w, 25.5, { x: 40, y: -20, rot }),
            /* codes in the front 14 inches; the back stays free */
            taken = at.map((k) => {
              const [x, y] = toWorld(p, (k - 0.5) * w, 18);
              return quad(x, y, 14, 8, rot);
            }),
            [s] = placeSizes([p], { taken });
          expect(s.fs).toBe(SIZES[0]);
          expect(onPiece(p, s)).toBe(true);
          for (const q of taken) expect(overlap(outlineOf(p, s), q, 0)).toBe(false);
        },
      ),
    );
  });
});
