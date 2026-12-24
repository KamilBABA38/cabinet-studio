import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import * as WH from './woodhoods.js';

const STYLES = Object.keys(WH.STYLES),
  COLORS = ['SW', 'SG'],
  isColor = (v) => COLORS.includes(v),
  hood = (hood, o) => ({ type: 'hood', hood, w: 36, h: 30, d: 22, z: 66, ...o }),
  anyHood = fc.record({
    type: fc.constant('hood'),
    hood: fc.constantFrom(...STYLES),
    w: fc.double({ min: 12, max: 72, noNaN: true }),
    h: fc.double({ min: 10, max: 96, noNaN: true }),
    d: fc.double({ min: 8, max: 36, noNaN: true }),
  });

describe('wood hoods', () => {
  it('come in ten styles and four widths, without a price', () => {
    const list = WH.hoodItems();
    expect(STYLES).toHaveLength(10);
    expect(list).toHaveLength(40);
    expect(new Set(list.map((i) => i.code)).size).toBe(40);
    expect(list.every((i) => WH.isWoodHood(i) && !('price' in i))).toBe(true);
    expect(list.find((i) => i.code === 'WH-TAPER36').name).toBe('Wood hood, tapered chimney 36"');
    expect(WH.named('xbrace', 40.5).name).toBe('Wood hood, X-brace farmhouse 40.5"');
    expect(WH.itemOf(list, 'box', 41).code).toBe('WH-BOX42');
  });

  it('leave the steel hoods alone', () => {
    expect(WH.isWoodHood({ type: 'hood', w: 30 })).toBe(false);
    expect(WH.isWoodHood({ type: 'hood', hood: 'from a newer version' })).toBe(false);
    expect(WH.isWoodHood({ type: 'hood', hood: 'toString' })).toBe(false);
    expect(WH.isWoodHood({ type: 'range', hood: 'box' })).toBe(false);
  });

  it('stay inside their size, and every part has a size', async () => {
    await fc.assert(
      fc.property(anyHood, (i) => {
        const E = 1e-6;
        let top = 0;
        for (const p of WH.partsOf(i)) {
          const [x0, x1, y0, y1, z0, z1] = WH.extent(p);
          expect(Math.min(x0 + i.w / 2, i.w / 2 - x1, y0, i.h - y1, z0, i.d - z1)).toBeGreaterThan(
            -E,
          );
          expect(Math.min(x1 - x0, z1 - z0)).toBeGreaterThan(0.01);
          if (p.k !== 'insert') expect(y1 - y0).toBeGreaterThan(0.01);
          for (const [n, r] of (p.rings ?? []).entries())
            if (n) expect(r.y).toBeGreaterThan(p.rings[n - 1].y);
          top = Math.max(top, y1);
        }
        expect(top).toBeCloseTo(i.h, 6);
      }),
    );
  });

  it('are the same on the left and on the right', async () => {
    const key = (p, s) => {
      const [x0, x1, ...rest] = WH.extent(p),
        /* the two boards of an X lie on each other */
        z = p.k === 'plate' ? rest.slice(0, 3) : rest;
      return [p.k, p.m, ...(s ? [-x1, x0 * -1] : [x0, x1]), ...z].map((v) =>
        typeof v === 'number' ? (v + 0).toFixed(4).replace('-0.0000', '0.0000') : v,
      );
    };
    await fc.assert(
      fc.property(anyHood, (i) => {
        const a = WH.partsOf(i),
          list = (s) => a.map((p) => key(p, s).join()).sort();
        expect(list(true)).toEqual(list(false));
      }),
    );
  });

  it('have trim that can have its own finish', () => {
    for (const s of STYLES)
      expect(new Set(WH.frontOf(hood(s)).map((p) => p.m))).toEqual(new Set(['body', 'band']));
  });

  it('look different from each other', () => {
    const looks = STYLES.map((s) => JSON.stringify(WH.frontOf(hood(s))));
    expect(new Set(looks).size).toBe(10);
  });

  it('follow the color of the kitchen until they have their own finish', () => {
    const f = (o) => WH.finishOf(hood('box', o), 'SW', isColor);
    expect(f({})).toEqual({ body: 'SW', band: 'SW' });
    expect(f({ color: 'walnut' })).toEqual({ body: 'walnut', band: 'walnut' });
    expect(f({ band: 'honey' })).toEqual({ body: 'SW', band: 'honey' });
    expect(f({ color: 'SG', band: 'SW' })).toEqual({ body: 'SG', band: 'SW' });
    expect(f({ color: 'gone', band: 'constructor' })).toEqual({ body: 'SW', band: 'SW' });
    /* a paint of the user's own */
    expect(f({ color: '#2c3b51', band: 'honey' })).toEqual({ body: '#2c3b51', band: 'honey' });
    expect(f({ color: '#2c3b5', band: '#7A1F2B' })).toEqual({ body: 'SW', band: '#7A1F2B' });
  });

  it('start 30" above a range and go up to the ceiling', () => {
    expect(WH.standing(96)).toEqual({ z: 66, h: 30 });
    expect(WH.standing(120)).toEqual({ z: 66, h: 54 });
    /* a low ceiling leaves no other place */
    expect(WH.standing(84)).toEqual({ z: 60, h: 24 });
  });

  it('go up to the ceiling or to the top of the cabinets', () => {
    const room = { h: 108, top: 90 },
      i = hood('box');
    expect(WH.reachOf(i, room)).toBe('own');
    expect(WH.reachTo(i, 'ceil', room)).toEqual({ z: 66, h: 42 });
    expect(WH.reachTo(i, 'cabs', room)).toEqual({ z: 66, h: 24 });
    for (const to of ['ceil', 'cabs'])
      expect(WH.reachOf({ ...i, ...WH.reachTo(i, to, room) }, room)).toBe(to);
    /* never flat */
    expect(WH.reachTo({ z: 85 }, 'cabs', room)).toEqual({ z: 78, h: 12 });
  });

  it('let the tile go up to the fan', () => {
    expect(WH.coverOf(hood('taper'))).toEqual({ z: 66, h: 30 });
    const m = WH.coverOf(hood('mantel'));
    expect(m.z).toBe(73);
    expect(m.z + m.h).toBe(96);
  });

  it('are as wide as they really are at a height', () => {
    const at = (s, y) => WH.sizeAt(hood(s), y, y + 2);
    expect(at('box', 18).w).toBeCloseTo(35.6);
    expect(at('taper', 0).w).toBe(36);
    expect(at('taper', 18).w).toBeLessThan(28);
    expect(at('curve', 18).w).toBeLessThan(at('taper', 18).w);
    expect(at('slim', 18).w).toBeCloseTo(15.12);
    expect(at('strap', 28).d).toBeLessThan(at('strap', 6).d);
    expect(at('box', 31)).toBeNull();
  });
});
