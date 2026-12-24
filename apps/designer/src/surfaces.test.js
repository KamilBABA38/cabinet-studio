import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PAINTS, isColor, paintOf } from './paints.js';
import { BOARDS, HERRING_OAK, STONES, herringWood, mean, table } from './surfaces.js';

const all = { ...STONES, wood: { make: () => herringWood(HERRING_OAK) } },
  made = Object.fromEntries(Object.entries(all).map(([k, p]) => [k, p.make()])),
  part = fc.double({ min: 0, max: 0.999, noNaN: true });

describe('drawn stones and floors', () => {
  it('go on without a seam where they repeat', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...Object.keys(all)), part, part, (k, u, v) => {
        const at = (x, y) => {
            const o = [0, 0, 0];
            made[k](x, y, o);
            return o;
          },
          a = at(u, v);
        /* on the line between two boards either one is right */
        const o = [];
        BOARDS.at(u * BOARDS.size[0], v * BOARDS.size[1], o);
        fc.pre(k !== 'wood' || o[2] > 1e-6);
        for (const b of [at(u + 1, v), at(u, v + 1)])
          for (let i = 0; i < 3; i++) expect(Math.abs(b[i] - a[i])).toBeLessThan(0.5);
      }),
      { numRuns: 400 },
    );
  });
  it('are colours everywhere', () => {
    for (const at of Object.values(made))
      for (let n = 0; n < 500; n++) {
        const o = [0, 0, 0];
        at((n * 0.317) % 1, (n * 0.713) % 1, o);
        for (const c of o) expect(c >= 0 && c <= 270).toBe(true);
      }
  });
  it('can be told apart: each differs from the others in colour or in how lively it is', () => {
    const look = Object.keys(STONES).map((k) => {
      const m = mean(made[k]);
      let far = 0;
      for (let n = 0; n < 1500; n++) {
        const o = [0, 0, 0];
        made[k]((n * 0.6180339) % 1, (n * 0.7548776) % 1, o);
        far += Math.hypot(o[0] - m[0], o[1] - m[1], o[2] - m[2]) / 1500;
      }
      return [k, m, far];
    });
    for (const [k, m, far] of look)
      for (const [k2, m2, far2] of look)
        if (k < k2)
          expect(
            Math.hypot(m[0] - m2[0], m[1] - m2[1], m[2] - m2[2]) + 2 * Math.abs(far - far2),
            `${k} and ${k2}`,
          ).toBeGreaterThan(8);
  });
  it('look the same from a table of values', () => {
    const f = (u, v) => Math.sin(6.2832 * u) * Math.cos(6.2832 * v),
      t = table(f);
    for (const [u, v] of [
      [0.1, 0.2],
      [0.999, 0.5],
      [1.3, -0.4],
    ])
      expect(t(u, v)).toBeCloseTo(f(u, v), 3);
  });
});

describe('wall paint', () => {
  it('is one of ours or any colour of the user', () => {
    expect(paintOf('greige')).toEqual(['greige', 'Greige', '#d4cdc2', 'Neutrals']);
    expect(paintOf('#A1B2C3')).toEqual(['#A1B2C3', 'Custom color', '#a1b2c3']);
    for (const v of ['gone', undefined, 'url(x)', '#12']) expect(paintOf(v)[0]).toBe('white');
    expect(new Set(PAINTS.map((p) => p[0])).size).toBe(PAINTS.length);
    expect(PAINTS.every((p) => isColor(p[2]))).toBe(true);
  });
});
