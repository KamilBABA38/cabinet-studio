import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { readShared, shareable } from './links/share.js';
import { COLORS, PATTERNS, chance, colorName, tileOf } from './tiles.js';

const all = Object.values(PATTERNS).flatMap((k) => Object.values(k)),
  at = (p, x, y) => {
    const o = [];
    p.at(x, y, o);
    return o;
  },
  spot = fc.record({
    p: fc.constantFrom(...all),
    u: fc.double({ min: 0, max: 0.999, noNaN: true }),
    v: fc.double({ min: 0, max: 0.999, noNaN: true }),
  });

describe('tile patterns', () => {
  it('go on without a seam where they repeat', async () => {
    await fc.assert(
      fc.property(spot, ({ p, u, v }) => {
        const [w, h] = p.size,
          a = at(p, u * w, v * h);
        /* on the line between two tiles either one is right */
        fc.pre(a[2] > 1e-6);
        for (const [dx, dy] of [
          [w, 0],
          [0, h],
        ]) {
          const b = at(p, u * w + dx, v * h + dy);
          expect(b[0]).toBeCloseTo(a[0] + dx, 6);
          expect(b[1]).toBeCloseTo(a[1] + dy, 6);
          expect(b[2]).toBeCloseTo(a[2], 6);
          expect(chance(p, b[0], b[1], 1)).toBe(chance(p, a[0], a[1], 1));
        }
      }),
    );
  });
  it('know the nearest edge: a step towards it stays on the tile, a longer one leaves it', async () => {
    await fc.assert(
      fc.property(spot, ({ p, u, v }) => {
        const [x, y] = [u * p.size[0], v * p.size[1]],
          [cx, cy, m, ex, ey] = at(p, x, y);
        /* the middle of a circle is as far from its edge in every direction */
        fc.pre(m > 0.01 && Math.hypot(x - cx, y - cy) > 1e-6);
        expect(Math.hypot(ex, ey)).toBeCloseTo(1, 6);
        const go = (d) => at(p, x + ex * d, y + ey * d),
          near = go(m * 0.98),
          far = go(m + 0.01);
        expect(near[0]).toBeCloseTo(cx, 6);
        expect(near[1]).toBeCloseTo(cy, 6);
        /* between circles there is only grout */
        if (far[2] > 0) expect(Math.hypot(far[0] - cx, far[1] - cy)).toBeGreaterThan(0.4);
      }),
    );
  });
});

describe('the colours of tiles', () => {
  it('are the usual ones until the user chooses', () => {
    expect(tileOf({ splash: 'subway' }, 'splash')).toMatchObject({
      tile: '#f1f0eb',
      grout: '#cfcdc7',
      own: false,
    });
    expect(tileOf({ floor: 'tile' }, 'floor')).toMatchObject({ tile: '#d3d1cb', grout: '#a9a7a1' });
    for (const v of ['none', 'slab', '4in', 'u:abc', 'toString', undefined])
      expect(tileOf({ splash: v }, 'splash')).toBeNull();
  });
  it('are those of the user, and never something that is not a colour', () => {
    const t = (tile, grout) => tileOf({ splash: 'hex', tile, grout }, 'splash');
    expect(t('#27384F', '#232425')).toMatchObject({ tile: '#27384f', grout: '#232425', own: true });
    expect(t('red', 'url(x)')).toMatchObject({ tile: '#f1f0eb', grout: '#cfcdc7' });
    /* light joints between dark tiles only when they are asked for */
    expect(t('#1d1e20', '').grout).toBe('#77777a');
    expect(colorName('#27384f')).toBe('Navy');
    expect(colorName('#123456')).toBe('Custom color');
    expect(new Set(COLORS.map((c) => c[0])).size).toBe(COLORS.length);
  });
  it('are in the link for a customer', () => {
    const style = {
        splash: 'penny',
        tile: '#27384f',
        grout: '#efeee9',
        ftile: '#1d1e20',
        floor: 'hex',
      },
      sent = shareable({ room: { w: 9, d: 9, h: 96 }, walls: [], items: [], opts: {}, style }, []);
    expect(readShared(JSON.parse(JSON.stringify(sent))).style).toMatchObject(style);
  });
});
