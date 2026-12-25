import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PAINTS, isColor, paintOf } from './paints.js';
import { BOARDS, HERRING_OAK, herringWood, mean } from './surfaces.js';

const wood = herringWood(HERRING_OAK),
  part = fc.double({ min: 0, max: 0.999, noNaN: true });

describe('the herringbone floor', () => {
  it('goes on without a seam where it repeats', async () => {
    await fc.assert(
      fc.property(part, part, (u, v) => {
        const at = (x, y) => {
            const o = [0, 0, 0];
            wood(x, y, o);
            return o;
          },
          a = at(u, v);
        /* on the line between two boards either one is right */
        const o = [];
        BOARDS.at(u * BOARDS.size[0], v * BOARDS.size[1], o);
        fc.pre(o[2] > 1e-6);
        for (const b of [at(u + 1, v), at(u, v + 1)])
          for (let i = 0; i < 3; i++) expect(Math.abs(b[i] - a[i])).toBeLessThan(0.5);
      }),
    );
  });
  it('has the colour of its wood from far away, a little darker because of the joints', () => {
    mean(wood).forEach((c, i) => {
      expect(c).toBeLessThan(HERRING_OAK[i]);
      expect(c).toBeGreaterThan(HERRING_OAK[i] * 0.88);
    });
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
