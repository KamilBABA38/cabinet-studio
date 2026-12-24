import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildBVH, LEAF, STACK } from './bvh.js';
import { pack, packDir } from './pack.js';

const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const sub = (a, b) => a.map((v, k) => v - b[k]);
const dot = (a, b) => a.reduce((s, v, k) => s + v * b[k], 0);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/* How far along the ray the triangle at place i of `tris` is hit */
function hit(tris, i, o, d) {
  const at = (k) => [...tris.subarray(i * 12 + k, i * 12 + k + 3)],
    [v, e1, e2] = [at(0), at(4), at(8)],
    p = cross(d, e2),
    det = dot(e1, p);
  if (Math.abs(det) < 1e-9) return Infinity;
  const s = sub(o, v),
    u = dot(s, p) / det,
    q = cross(s, e1),
    w = dot(d, q) / det,
    t = dot(e2, q) / det;
  return u < 0 || w < 0 || u + w > 1 || t < 1e-4 ? Infinity : t;
}
/* The same walk through the tree as the shader does */
function walk({ nodes, tris }, o, d) {
  const refs = new Uint32Array(nodes.buffer, nodes.byteOffset, nodes.length),
    todo = [0];
  let best = Infinity,
    most = 1;
  while (todo.length) {
    const r = todo.pop();
    if (r >= LEAF) {
      const first = r & 0x7ffffff,
        count = ((r >>> 27) & 15) + 1;
      for (let i = first; i < first + count; i++) best = Math.min(best, hit(tris, i, o, d));
      continue;
    }
    for (const side of [0, 8]) {
      let a = 0,
        b = best;
      for (let k = 0; k < 3; k++) {
        const p = (nodes[r * 16 + side + k] - 1e-3 - o[k]) / d[k],
          q = (nodes[r * 16 + side + 4 + k] + 1e-3 - o[k]) / d[k];
        a = Math.max(a, Math.min(p, q));
        b = Math.min(b, Math.max(p, q));
      }
      if (a <= b) todo.push(refs[r * 16 + (side ? 7 : 3)]);
    }
    most = Math.max(most, todo.length);
  }
  return { best, most };
}
const num = fc.integer({ min: -10000, max: 10000 }).map((v) => v / 100),
  point = fc.tuple(num, num, num),
  soup = fc.array(fc.tuple(point, point, point), { minLength: 1, maxLength: 120 });

describe('the tree of boxes', () => {
  it('finds the same first hit as trying every triangle', async () => {
    await fc.assert(
      fc.property(soup, point, point, (list, o, to) => {
        const d = to.map((v) => v || 0.5);
        const pos = new Float32Array(list.flat(2));
        let s;
        try {
          s = pack([{ pos, m: ONE, mat: 0 }]);
        } catch {
          return; // every triangle was flat
        }
        let all = Infinity;
        for (let i = 0; i < s.count; i++) all = Math.min(all, hit(s.tris, i, o, d));
        const { best, most } = walk(s, o, d);
        expect(best).toBe(all);
        expect(most).toBeLessThanOrEqual(s.depth + 2);
      }),
    );
  });

  it('keeps every triangle once and stays shallow, also when all are in one place', () => {
    const n = 20000,
      tri = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) tri.set([1, 1, 1, 2, 1, 1, 1, 2, 1], i * 9);
    /* sizes that make the cheapest cut take one triangle at a time */
    for (let i = 0; i < 4000; i++) tri.set([2 ** (i / 40), 0, 0, 0, 1, 0, 0, 0, 1], i * 9);
    const { order, depth } = buildBVH(tri);
    expect(new Set(order).size).toBe(n);
    expect(depth).toBeLessThan(STACK - 1);
  });

  it('does not accept a scene without anything in it', () => {
    expect(() => pack([])).toThrow('cannot be rendered');
  });
});

describe('packing', () => {
  it('stores directions closely enough', async () => {
    await fc.assert(
      fc.property(point, (p) => {
        const l = Math.hypot(...p);
        fc.pre(l > 0.1);
        const v = packDir(...p),
          s = (x) => ((x << 16) >> 16) / 32767;
        let [x, y] = [s(v & 0xffff), s(v >>> 16)];
        const z = 1 - Math.abs(x) - Math.abs(y);
        if (z < 0)
          [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
        const q = Math.hypot(x, y, z);
        expect(dot(p, [x, y, z]) / l / q).toBeGreaterThan(0.99999);
      }),
    );
  });

  it('places meshes, turns their normals and measures their textures', () => {
    /* a 1 x 1 square in the xy plane, twice as wide, moved up by 5, with one picture on it */
    const s = pack([
      {
        pos: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
        nrm: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
        uv: [0, 0, 1, 0, 1, 1, 0, 1],
        idx: [0, 1, 2, 0, 2, 3],
        m: [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 5, 0, 1],
        mat: 7,
      },
    ]);
    expect(s.count).toBe(2);
    const ids = new Uint32Array(s.tris.buffer),
      n = new Uint32Array(s.info.buffer);
    for (const i of [0, 1]) {
      expect(ids[i * 12 + 3]).toBe(7);
      expect(s.tris[i * 12 + 1]).toBeGreaterThanOrEqual(5);
      expect(n[i * 12]).toBe(packDir(0, 0, 1));
      expect(s.info[i * 12 + 3]).toBeCloseTo(Math.SQRT1_2);
    }
  });

  it('leaves out triangles without a surface', () => {
    const s = pack([
      { pos: [0, 0, 0, 1, 1, 1, 2, 2, 2, 0, 0, 0, 1, 0, 0, 0, 1, 0], m: ONE, mat: 0 },
    ]);
    expect(s.count).toBe(1);
  });
});
