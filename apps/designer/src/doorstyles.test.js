import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  accessoryStyle,
  connected,
  frontBehind,
  priceIn,
  priceRows,
  stylesIn,
} from './doorstyles.js';
import { toWorld } from './geometry.js';

/* invented prices */
const catalog = {
  B24: { code: 'B24', type: 'base', w: 24, h: 34.5, d: 24, prices: { SW: 100, SE: 130 }, asm: 25 },
  TK8: { code: 'TK8', type: 'accessory', price: 10 },
  B18: { code: 'B18', type: 'base', w: 18, h: 34.5, d: 24, prices: { SW: 80 } },
};
const plain = { styleUp: 0, mult: 1, markup: 0 };
const rows = (lines, o = {}) =>
  priceRows(
    lines.map((l) => ({ key: l.code, item: {}, qty: 1, n: 0, over: null, note: '', ...l })),
    { find: (code) => catalog[code], pr: plain, asm: false, kitchen: 'SW', ...o },
  );

describe('prices per door style', () => {
  it('take the price of the style, else the one price for all styles', () => {
    expect(priceIn(catalog.B24, 'SE')).toBe(130);
    expect(priceIn(catalog.TK8, 'SE')).toBe(10);
    expect(priceIn(catalog.B18, 'SE')).toBeNull();
  });
  it('make two rows of the same code in two styles, each with its own price', () => {
    const r = rows([
      { code: 'B24', style: 'SW', n: 1 },
      { code: 'B24', style: 'SE', n: 2 },
      { code: 'B24', style: 'SW', n: 3 },
    ]);
    expect(r.map((q) => [q.code, q.style, q.qty, q.unit, q.total, q.nums])).toEqual([
      ['B24', 'SW', 2, 100, 200, [1, 3]],
      ['B24', 'SE', 1, 130, 130, [2]],
    ]);
  });
  it('apply upcharge, multiplier, markup and assembly to each style', () => {
    const pr = { styleUp: 10, mult: 0.5, markup: 20 },
      [r] = rows([{ code: 'B24', style: 'SE' }], { pr, asm: true });
    expect(r.list).toBe(130);
    expect(r.cu).toBeCloseTo(130 * 1.1 * 0.5 + 25, 8);
    expect(r.unit).toBeCloseTo((130 * 1.1 * 0.5 + 25) * 1.2, 8);
  });
  it('do not borrow the price of another style, and a typed price wins', () => {
    const [a, b] = rows([
      { code: 'B18', style: 'SE' },
      { code: 'B18', style: 'SE', key: 'typed', over: 95 },
    ]);
    expect([a.unit, a.total]).toEqual([null, 0]);
    expect(b.unit).toBe(95);
  });
  it('cost the same in one style as adding up the catalog prices', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.constantFrom('SW', 'SE'), { minLength: 1, maxLength: 30 }),
        (styles) => {
          const r = rows(styles.map((style) => ({ code: 'B24', style }))),
            sum = styles.reduce((a, s) => a + catalog.B24.prices[s], 0);
          expect(r.reduce((a, q) => a + q.total, 0)).toBe(sum);
          expect(r).toHaveLength(new Set(styles).size);
        },
      ),
    );
  });
  it('list the styles that are used, the kitchen first', () => {
    const r = rows([
      { code: 'B24', style: 'SE' },
      { code: 'TK8', style: null },
      { code: 'B24', style: 'SW' },
    ]);
    expect(stylesIn(r, 'SW')).toEqual(['SW', 'SE']);
    expect(stylesIn(r.slice(0, 2), 'SW')).toEqual(['SE']);
    expect(stylesIn([], 'SD')).toEqual(['SD']);
  });
  it('keep hidden accessories together unless their price depends on the style', () => {
    expect(accessoryStyle('ROT18', { price: 50 }, 'SE')).toBeNull();
    expect(accessoryStyle('ROT18', { prices: { SE: 50 } }, 'SE')).toBe('SE');
    expect(accessoryStyle('GR30', { price: 50 }, 'SE')).toBe('SE');
  });
});

let n = 0;
const cab = (x, y, o = {}) => ({ id: 'c' + n++, x, y, z: 0, w: 24, d: 24, rot: 0, ...o });
const quads = (i) => [
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => toWorld(i, (a * i.w) / 2, (b * i.d) / 2)),
];
const ids = (list) => list.map((i) => i.id).sort();

describe('cabinets in one piece', () => {
  it('are an island with cabinets back to back, at any angle', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 359 }), (rot) => {
        const at = (x, y, turn = 0) => {
            const [X, Y] = toWorld({ x: 80, y: 80, rot }, x, y);
            return cab(X, Y, { rot: (rot + turn) % 360 });
          },
          island = [at(0, 0), at(24, 0), at(0, 24, 180), at(24, 24, 180)],
          wall = [at(0, -60), at(24, -60)];
        expect(ids(connected(island[0], [...wall, ...island], quads))).toEqual(ids(island));
      }),
    );
  });
  it('do not include wall cabinets above or cabinets that only meet at a corner', () => {
    const a = cab(12, 12),
      b = cab(36, 12),
      above = cab(12, 6, { z: 54, d: 12 }),
      diagonal = cab(60, 36);
    expect(ids(connected(a, [a, b, above, diagonal], quads))).toEqual(ids([a, b]));
    expect(ids(connected(above, [a, b, above, diagonal], quads))).toEqual(ids([above]));
  });
});

describe('the front behind a molding', () => {
  const front = (key, x0, x1, o) => ({
    ...{ key, a: [x0, 12], b: [x1, 12], rot: 0, z: 84, foot: 54, top: 84 },
    ...o,
  });
  const edges = [front('a', 0, 30), front('b', 30, 90)];
  const crown = { code: 'CM', x: 40, y: 13.25, z: 84, w: 80, h: 3.75, d: 2.5, rot: 0 };
  it('is the one it covers most', () => {
    expect(frontBehind(crown, edges).key).toBe('b');
    expect(frontBehind({ ...crown, x: 10, w: 20 }, edges).key).toBe('a');
  });
  it('is none when the molding is somewhere else', () => {
    expect(frontBehind({ ...crown, y: 60 }, edges)).toBeNull();
    expect(frontBehind({ ...crown, z: 34 }, edges)).toBeNull();
    expect(frontBehind({ ...crown, rot: 90 }, edges)).toBeNull();
  });
  it('is found for an upright piece at the end of a cabinet', () => {
    const scribe = { code: 'SM8', x: 89.6, y: 12.1, z: 54, w: 0.75, h: 30, d: 0.25, rot: 0 };
    expect(frontBehind(scribe, edges).key).toBe('b');
  });
});
