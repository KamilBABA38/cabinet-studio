import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { cameraOf, largePicture, moveViews, nextName, pictureFov, readViews } from './views.js';

const view = (o = {}) => ({
  id: 'a',
  name: 'View 1',
  pos: [10, 60, 100],
  target: [70, 40, 10],
  fov: 38,
  asp: 1.5,
  quote: true,
  ...o,
});

describe('names', () => {
  it('counts up and skips names that are taken', () => {
    expect(nextName([])).toBe('View 1');
    expect(nextName([view()])).toBe('View 2');
    expect(nextName([view({ name: 'View 2' })])).toBe('View 3');
    expect(nextName([view({ name: 'Sink side' })])).toBe('View 2');
  });
});

describe('views from a file', () => {
  it('keeps good views as they are', () => {
    const all = [view(), view({ id: 'b', name: 'Sink side', quote: false })];
    expect(readViews(all)).toEqual(all);
  });

  it('leaves out what is not a view', () => {
    const bad = [null, 'x', {}, view({ pos: [1, 2] }), view({ target: [1, null, 3] })];
    expect(readViews([...bad, view({ fov: 0 }), view()])).toEqual([view()]);
    expect(readViews(undefined)).toEqual([]);
    expect(readViews({})).toEqual([]);
  });
});

describe('camera', () => {
  it('is saved in short numbers', () => {
    const c = cameraOf({ ...view(), pos: [1 / 3, 2 / 3, 1], fov: 38.00001 });
    expect(c).toEqual({ pos: [0.333, 0.667, 1], target: [70, 40, 10], fov: 38, asp: 1.5 });
  });

  it('moves with the plan and keeps its height', () => {
    const [v] = moveViews([view()], 12, -20);
    expect(v).toEqual(view({ pos: [-2, 60, 120], target: [58, 40, 30] }));
  });
});

describe('picture', () => {
  it('shows at least what the screen showed', async () => {
    const half = (deg) => Math.tan((deg * Math.PI) / 360);
    await fc.assert(
      fc.property(
        fc.double({ min: 20, max: 80, noNaN: true }),
        fc.double({ min: 0.3, max: 4, noNaN: true }),
        fc.double({ min: 0.5, max: 2.5, noNaN: true }),
        (fov, asp, shape) => {
          const f = pictureFov(view({ fov, asp }), shape);
          expect(half(f)).toBeGreaterThanOrEqual(half(fov) - 1e-9);
          expect(half(f) * shape).toBeGreaterThanOrEqual(half(fov) * asp - 1e-9);
          expect(f).toBeLessThan(180);
        },
      ),
    );
  });

  it('is large when it has no partner', () => {
    expect([1, 2, 3, 4, 5].map((n) => largePicture(n, false))).toEqual([0, -1, 0, -1, 0]);
    expect([1, 2, 3, 4, 5].map((n) => largePicture(n, true))).toEqual([0, -1, 2, -1, 4]);
  });
});
