import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { STONES, cells, inches, layers, line, rows, table } from './stones.js';
import { mean } from './surfaces.js';

const ids = Object.keys(STONES),
  made = Object.fromEntries(ids.map((k) => [k, STONES[k].make()])),
  part = fc.double({ min: 0, max: 0.999, noNaN: true }),
  at = (k, u, v) => {
    const o = [0, 0, 0];
    made[k](u, v, o);
    return o;
  };

describe('countertops', () => {
  it('still have every one that designs of before may use', () => {
    expect(ids).toEqual(
      expect.arrayContaining(
        'quartz marble softvein goldvein whitegranite quartzite beigegranite butcher walnut lightgray concrete soapstone granite blackvein'.split(
          ' ',
        ),
      ),
    );
  });
  it('go on without a seam where they repeat', () => {
    /* a crystal or a strip may end exactly at a point that is compared, so nearly all have to be the same */
    for (const k of ids) {
      let off = 0;
      for (let n = 0; n < 300; n++) {
        const u = (n * 0.6180339) % 1,
          v = (n * 0.7548776) % 1,
          a = at(k, u, v);
        for (const b of [at(k, u + 1, v), at(k, u, v + 1)])
          if (a.some((c, i) => Math.abs(c - b[i]) > 0.5)) off++;
      }
      expect(off, k).toBeLessThan(4);
    }
  });
  it('are colours everywhere', () => {
    for (const k of ids)
      for (let n = 0; n < 400; n++)
        for (const c of at(k, (n * 0.317) % 1, (n * 0.713) % 1))
          expect(c >= 0 && c <= 285, `${k} ${c}`).toBe(true);
  });
  it('are not brighter than real white stone, which would have no pattern in the light', () => {
    for (const k of ids) expect(Math.max(...mean(made[k])), k).toBeLessThan(243);
  });
  it('do not repeat within ten feet when they have veins, layers or strips', () => {
    for (const k of ['marble', 'softvein', 'goldvein', 'sagequartzite', 'quartzite', 'soapstone'])
      expect(inches(k)).toEqual([120, 120]);
    for (const k of ['butcher', 'walnut']) expect(inches(k)).toEqual([120, 60]);
  });
  it('can be told apart from a step away: by colour, or by how much one inch differs from another', () => {
    const look = ids.map((k) => {
      const m = mean(made[k]),
        [w, h] = inches(k);
      let far = 0;
      for (let n = 0; n < 300; n++) {
        const s = [0, 0, 0];
        for (let i = 0; i < 36; i++)
          at(
            k,
            ((n * 0.6180339) % 1) + (i % 6) / 6 / w,
            ((n * 0.7548776) % 1) + ((i / 6) | 0) / 6 / h,
          ).forEach((c, q) => (s[q] += c / 36));
        far += Math.hypot(s[0] - m[0], s[1] - m[1], s[2] - m[2]) / 300;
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
  it('are the same picture in parts, with every dot solid', () => {
    const whole = rows('walnut', 40, 20, 0, 20);
    expect(whole).toHaveLength(40 * 20 * 4);
    expect([...rows('walnut', 40, 20, 5, 9)]).toEqual([...whole.slice(5 * 160, 9 * 160)]);
    for (let k = 3; k < whole.length; k += 4) expect(whole[k]).toBe(255);
  });
});

describe('what stones are made of', () => {
  it('a table of values is as good as the values', () => {
    const f = (u, v) => Math.sin(6.2832 * u) * Math.cos(6.2832 * v),
      t = table(f);
    for (const [u, v] of [
      [0.1, 0.2],
      [0.999, 0.5],
      [1.3, -0.4],
    ])
      expect(t(u, v)).toBeCloseTo(f(u, v), 3);
  });
  it('layers fill the whole thickness and every place is inside of one', async () => {
    const all = layers(
        50,
        [
          [0.6, 1, 6],
          [0.4, 0.3, 2],
        ],
        7,
      ),
      q = [];
    await fc.assert(
      fc.property(part, (s) => {
        all(s, q);
        expect(q[0] === 0 || q[0] === 1).toBe(true);
        expect(q[2] + q[3]).toBeGreaterThan(0.1);
        expect(q[2] + q[3]).toBeLessThan(9);
        /* the next layer begins where this one ends */
        const [, , , up, , above] = q;
        all(s + (up + 0.02) / 50, q);
        expect(q[4]).toBe(above);
      }),
    );
  });
  it('a point of a crystal is nearer to its middle than to the next one', async () => {
    const f = cells(12, 3),
      o = [];
    await fc.assert(
      fc.property(part, part, (u, v) => {
        f(u, v, o);
        expect(o[2]).toBeLessThan(1.5);
        expect(o[3]).toBeGreaterThanOrEqual(0);
        const [a, b] = o;
        f(u + 1, v - 1, o);
        expect(Math.abs(o[3])).toBeLessThan(2);
        if (o[3] > 1e-6) expect([o[0], o[1]]).toEqual([a, b]);
      }),
    );
  });
  it('noise along a line closes and stays between -1 and 1', () => {
    const f = line(9, 4, 5);
    expect(f(0.99999)).toBeCloseTo(f(0), 1);
    for (let s = -1; s < 2; s += 0.013) expect(Math.abs(f(s))).toBeLessThanOrEqual(1);
  });
});
