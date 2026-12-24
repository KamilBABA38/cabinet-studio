import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { allBlocks, bite, cost, dirty, pace, QUALITY } from './plan.js';

const xy = (b) => [b & 0xffff, b >>> 16];

describe('the blocks of a photo', () => {
  it('cover every pixel once, the middle first', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 900 }), fc.integer({ min: 1, max: 700 }), (w, h) => {
        const b = [...allBlocks(w, h)],
          nx = Math.ceil(w / 8),
          ny = Math.ceil(h / 8);
        expect(b).toHaveLength(nx * ny);
        expect(new Set(b).size).toBe(nx * ny);
        expect(b.every((q) => xy(q)[0] < nx && xy(q)[1] < ny)).toBe(true);
      }),
      { numRuns: 30 },
    );
    const [x, y] = xy(allBlocks(1600, 900)[0]);
    expect(Math.abs(x - 100)).toBeLessThan(5);
    expect(Math.abs(y - 56)).toBeLessThan(5);
  });

  it('get more light only where the picture is not clean, and right next to that', () => {
    const w = 80,
      all = allBlocks(w, 80),
      error = new Float32Array(100);
    expect(dirty(all, error, w, 0.01)).toHaveLength(0);
    error[4 * 10 + 5] = 0.02;
    expect(
      [...dirty(all, error, w, 0.01)]
        .map(xy)
        .every(([x, y]) => Math.abs(x - 5) < 2 && Math.abs(y - 4) < 2),
    ).toBe(true);
    expect(dirty(all, error, w, 0.01)).toHaveLength(9);
    /* just above the limit: only the block itself */
    error[4 * 10 + 5] = 0.012;
    expect(dirty(all, error, w, 0.01)).toHaveLength(1);
    /* a corner has no neighbours on the other side of the picture */
    error.fill(0)[9] = 1;
    expect(dirty(all, error, w, 0.01)).toHaveLength(4);
  });
});

describe('the size of one step', () => {
  it('starts small, then follows the measured speed', () => {
    expect(pace(undefined, 1, 30)).toBe(128);
    expect(pace(0.003, 1, 30)).toBe(10000);
    expect(pace(0.003, 4, 30)).toBe(2500);
    /* a very slow card still gets something to do, a very fast one not more than one call allows */
    expect(pace(50, 8, 30)).toBe(16);
    expect(pace(1e-9, 1, 30)).toBe(65535);
  });

  it('is not misled by a step that had to wait for another program', () => {
    let c = cost(undefined, 1000, 3);
    expect(c).toBeCloseTo(0.003);
    c = cost(c, 1000, 150);
    expect(c).toBeLessThan(0.004);
    /* but learns when everything became slower */
    for (let k = 0; k < 60; k++) c = cost(c, 1000, 150);
    expect(c).toBeCloseTo(0.15);
  });

  it('grows while other programs make every step wait, up to a safe limit', () => {
    let aim = 30;
    for (let k = 0; k < 20; k++) aim = bite(aim, 30, 200);
    expect(aim).toBe(160);
    for (let k = 0; k < 20; k++) aim = bite(aim, 30, 32);
    expect(aim).toBe(30);
  });
});

it('a better quality is larger, cleaner and never gives up earlier', () => {
  const { fast, good, best } = QUALITY;
  for (const [a, b] of [
    [fast, good],
    [good, best],
  ]) {
    expect(b.w * b.h).toBeGreaterThan(a.w * a.h);
    expect(b.error).toBeLessThan(a.error);
    expect(b.least).toBeGreaterThanOrEqual(a.least);
    expect(b.budget).toBeGreaterThan(a.budget);
    for (const q of [a, b]) expect(q.w / q.h).toBeCloseTo(16 / 9);
  }
});
