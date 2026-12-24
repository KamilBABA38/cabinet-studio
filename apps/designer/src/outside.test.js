import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { lookOf } from './renders.js';
import { cleanOutside, DEPTH, outsideOf, preview, readOutside, seen, standing } from './outside.js';

const set = (o) => ({ pic: 'u:garden', x: 0, y: 0, k: 1, ...o }),
  opening = (a, b, y0, y1, i) => ({ i: { type: 'window', ...i }, a, b, y0, y1 }),
  size = fc.double({ min: 12, max: 120, noNaN: true }),
  ratio = fc.double({ min: 0.3, max: 3, noNaN: true });

describe('the reference to a picture', () => {
  it('is kept, and limited to sensible values', () => {
    expect(readOutside(set({ x: 0.2 }))).toEqual(set({ x: 0.2 }));
    expect(readOutside({ pic: 'u:a', x: 9, y: 'b', k: 0 })).toEqual({
      pic: 'u:a',
      x: 1,
      y: 0,
      k: 0.5,
    });
  });
  it('is left out when it is damaged', () => {
    for (const o of [null, 3, {}, { pic: 'garden' }, { pic: 'u:"><img>' }, { pic: 5 }])
      expect(readOutside(o)).toBeUndefined();
  });
  it('leaves an old project without the field as it is', () => {
    const p = { v: 5, items: [{ id: 'w', type: 'window' }], opts: { counter: true } };
    expect(cleanOutside(p)).toEqual(p);
    expect(outsideOf(p.items[0], p.opts)).toBeUndefined();
  });
  it('removes only damaged choices from a project', () => {
    const p = {
      items: [
        { id: 'a', out: set() },
        { id: 'b', out: 7 },
      ],
      opts: { toe: true, outside: 1 },
    };
    expect(cleanOutside(p)).toEqual({
      items: [{ id: 'a', out: set() }, { id: 'b' }],
      opts: { toe: true },
    });
  });
  it('of one window goes before the one for all windows', () => {
    const own = set({ pic: 'u:street' });
    expect(outsideOf({ out: own }, { outside: set() })).toBe(own);
    expect(outsideOf({}, { outside: set() })).toEqual(set());
  });
  it('makes a saved render out of date when it changes', () => {
    const p = { items: [{ id: 'w' }], room: {}, walls: [], style: {}, opts: {} },
      all = { ...p, opts: { outside: set() } },
      one = { ...p, items: [{ id: 'w', out: set() }] };
    expect(new Set([p, all, one].map((q) => lookOf(q))).size).toBe(3);
  });
});

describe('the picture behind the wall', () => {
  it('fills the window from the usual place and is never stretched', async () => {
    await fc.assert(
      fc.property(size, size, ratio, (w, h, r) => {
        const o = opening(10, 10 + w, 30, 30 + h),
          p = standing(o, [o], { outside: set() }, r),
          b = preview(p, o);
        expect(p.h / p.w).toBeCloseTo(r, 9);
        expect(b.left).toBeLessThanOrEqual(0);
        expect(b.top).toBeLessThanOrEqual(0);
        expect(b.left + b.w).toBeGreaterThanOrEqual(100);
        expect(b.top + b.h).toBeGreaterThanOrEqual(100);
        expect((b.h * h) / (b.w * w)).toBeCloseTo(r, 6);
      }),
    );
  });
  it('is one picture for the windows of a wall that share it', () => {
    const a = opening(0, 30, 40, 80),
      b = opening(60, 90, 40, 80),
      own = opening(100, 130, 40, 80, { out: set({ pic: 'u:street' }) }),
      ops = [a, b, own],
      opts = { outside: set() };
    expect(standing(a, ops, opts, 0.6)).toEqual(standing(b, ops, opts, 0.6));
    expect(standing(a, ops, opts, 0.6).cx).toBe(45);
    expect(standing(own, ops, opts, 0.6).cx).toBe(115);
  });
  it('moves and grows as the user says', () => {
    const o = opening(0, 40, 40, 80),
      at = (s) => standing(o, [o], { outside: set(s) }, 0.5),
      p = at({});
    expect(at({ k: 2 }).w).toBeCloseTo(2 * p.w, 9);
    expect(at({ x: 0.5 }).cx).toBeCloseTo(p.cx + p.w / 2, 9);
    expect(at({ y: -0.5 }).cz).toBeCloseTo(p.cz - p.h / 2, 9);
  });
  it('shows the place where the line of sight meets it', async () => {
    const r = { cx: 20, cz: 60, w: 200, h: 100 },
      s = fc.double({ min: -100, max: 100, noNaN: true });
    await fc.assert(
      fc.property(s, s, s, s, fc.double({ min: 5, max: 400, noNaN: true }), (x, z, es, ez, d) => {
        const [u, v] = seen(r, x, z, { s: es, z: ez, d }),
          t = (d + DEPTH) / d;
        expect(r.cx + (u - 0.5) * r.w).toBeCloseTo(es + (x - es) * t, 6);
        expect(r.cz + (v - 0.5) * r.h).toBeCloseTo(ez + (z - ez) * t, 6);
      }),
    );
  });
  it('shifts against the window when the viewer walks', () => {
    const r = { cx: 0, cz: 0, w: 100, h: 100 },
      at = (s) => seen(r, 0, 0, { s, z: 0, d: 100 })[0];
    expect(at(-50)).toBeGreaterThan(at(0));
    expect(at(50)).toBeLessThan(at(0));
  });
});
