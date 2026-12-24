import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { fbm, noise } from './noise.js';

/* the way the first textures were made: slow, but every kitchen's stone and tile looks like this */
function plain(per, sd) {
  let q = sd * 7919 + 13;
  const r = () => (q = (q * 16807) % 2147483647) / 2147483647,
    G = Array.from({ length: per * per }, () => {
      const a = r() * 6.2832;
      return [Math.cos(a), Math.sin(a)];
    }),
    f = (t) => t * t * t * (t * (t * 6 - 15) + 10),
    m = (a) => ((a % per) + per) % per;
  return (x, y) => {
    const i = Math.floor(x * per),
      j = Math.floor(y * per),
      u = x * per - i,
      v = y * per - j,
      g = (a, b) => {
        const e = G[m(j + b) * per + m(i + a)];
        return e[0] * (u - a) + e[1] * (v - b);
      },
      a = g(0, 0),
      b = g(1, 0),
      c = g(0, 1),
      d = g(1, 1);
    return 1.5 * (a + (b - a) * f(u) + (c - a) * f(v) + (a - b - c + d) * f(u) * f(v));
  };
}
const at = fc.double({ min: -3, max: 3, noNaN: true });

it('is the same noise as always, so stone and tile keep their pattern', async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 24 }),
      fc.integer({ min: 0, max: 90 }),
      at,
      at,
      (p, s, x, y) => {
        expect(noise(p, s)(x, y)).toBeCloseTo(plain(p, s)(x, y), 12);
      },
    ),
  );
});
it('repeats without a seam', async () => {
  const f = fbm(3, 4, 7);
  await fc.assert(
    fc.property(at, at, (x, y) => {
      expect(f(x + 1, y)).toBeCloseTo(f(x, y), 9);
      expect(f(x, y - 1)).toBeCloseTo(f(x, y), 9);
    }),
  );
});
