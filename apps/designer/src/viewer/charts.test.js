import * as fc from 'fast-check';
import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { CHART, NUMBERS, Shelves, shape, tiles } from './charts.js';
import { roof } from './light.js';

const mesh = (g, { at = [0, 0, 0], turn = 0, flags = 0 } = {}) => {
  const m = new T.Matrix4().makeRotationY(turn).setPosition(...at);
  return {
    pos: g.attributes.position.array,
    nrm: g.attributes.normal.array,
    uv: g.attributes.uv.array,
    idx: g.index?.array,
    m: m.elements,
    flags,
  };
};
/* where the light map keeps the light of corner i */
const kept = (s, i) => {
  const c = s.charts.subarray(s.chart[i] * CHART, (s.chart[i] + 1) * CHART),
    [a, b] = [s.at[i * 2] - 0.5, s.at[i * 2 + 1] - 0.5];
  return [0, 1, 2].map((k) => c[2 + k] + c[5 + k] * a + c[8 + k] * b);
};

describe('cutting a kitchen into flat pieces', () => {
  it('gives every side of a cabinet its own piece, and every corner its place on it', async () => {
    const size = fc.double({ min: 4, max: 90, noNaN: true });
    await fc.assert(
      fc.property(size, size, size, fc.double({ min: 0, max: 6, noNaN: true }), (w, h, d, turn) => {
        const s = shape([mesh(new T.BoxGeometry(w, h, d), { at: [50, 20, 30], turn })]);
        expect(s.charts.length / CHART).toBe(6);
        expect(s.order).toHaveLength(12);
        for (let i = 0; i < s.chart.length; i++)
          kept(s, i).forEach((v, k) => expect(v).toBeCloseTo(s.pos[i * 3 + k], 2));
      }),
    );
  });
  it('keeps the light of small round things outside of them', () => {
    const s = shape([mesh(new T.SphereGeometry(1.5, 24, 16), { at: [10, 10, 10] })]);
    expect(s.charts.length).toBeGreaterThan(0);
    for (let c = 0; c < s.charts.length; c += CHART) {
      expect([s.charts[c], s.charts[c + 1]]).toEqual([1, 1]);
      const [x, y, z] = s.charts.subarray(c + 2, c + 5);
      /* 0.12" further out, where light.js starts, nothing of the ball is in the way */
      expect(Math.hypot(x - 10, y - 10, z - 10) + 0.12).toBeGreaterThan(1.5);
    }
  });
  it('keeps glass and lamps out of the way of light, but draws them', () => {
    const box = new T.BoxGeometry(20, 20, 1),
      s = shape([mesh(box), mesh(box, { at: [0, 0, 9], flags: 4 })]);
    expect(s.idx).toHaveLength(72);
    expect([...s.ends]).toEqual([36, 72]);
    expect(Math.max(...s.order)).toBeLessThan(12);
  });
});

describe('the light map', () => {
  it('never puts two pieces on the same dots', async () => {
    const piece = fc.tuple(fc.integer({ min: 1, max: 40 }), fc.integer({ min: 1, max: 40 }));
    await fc.assert(
      fc.property(fc.array(piece, { maxLength: 60 }), (list) => {
        const map = new Shelves(128, 128),
          used = new Set();
        for (const [w, h] of list) {
          const at = map.put(w, h);
          if (!at) continue;
          expect(at[0] + w).toBeLessThanOrEqual(128);
          expect(at[1] + h).toBeLessThanOrEqual(128);
          for (let y = at[1]; y < at[1] + h; y++)
            for (let x = at[0]; x < at[0] + w; x++) {
              expect(used.has(y * 128 + x)).toBe(false);
              used.add(y * 128 + x);
            }
        }
      }),
    );
  });
  it('calculates every dot of a piece once', () => {
    const chart = new Float64Array(CHART);
    [chart[0], chart[1]] = [70, 33];
    const list = tiles(chart, 0, 5, 9, []);
    let dots = 0;
    for (let i = 0; i < list.length; i += NUMBERS) dots += list[i + 2] * list[i + 3];
    expect(dots).toBe(70 * 33);
  });
});

describe('the tree over all cabinets', () => {
  it('reaches every one of them', () => {
    for (const n of [0, 1, 2, 3, 17]) {
      const parts = Array.from({ length: n }, (_, k) => ({
          box: [k * 10, 0, 0, k * 10 + 9, 30, 24],
          ref: -100 - k,
        })),
        nodes = new Float32Array(Math.max(1, n) * 16),
        found = [],
        todo = [0];
      roof(nodes, parts);
      while (todo.length) {
        const at = todo.pop() * 16;
        for (const side of [0, 8]) {
          const ref = nodes[at + 3 + side / 2];
          if (nodes[at + side] > nodes[at + side + 4] || nodes[at + side] === 1e30) continue;
          if (ref <= -100) found.push(ref);
          else if (ref > 0) todo.push(ref);
        }
      }
      expect(found.sort((a, b) => b - a)).toEqual(parts.map((p) => p.ref));
    }
  });
});
