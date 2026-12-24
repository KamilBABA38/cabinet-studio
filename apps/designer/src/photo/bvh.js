/* The tree of boxes that lets the photo render find what a ray hits without trying every triangle.
   Pure: numbers in, numbers out, so it runs in a worker and in tests.

   Every inner node holds the boxes of its two children (16 numbers, four vec4 on the graphics card):
   [min0, ref0] [max0, ref1] [min1, -] [max1, -]. A ref is another node, or, with the top bit set,
   a leaf: 4 bits for the number of triangles - 1 and 27 bits for the first one. */
export const LEAF = 0x80000000;
/* A ray never has more than this many boxes waiting, see SPLIT_EVENLY */
export const STACK = 40;
const BINS = 16,
  MAX_LEAF = 4,
  /* Deeper than this the tree is halved by count, so its depth has a limit */
  SPLIT_EVENLY = 18,
  /* Cost of one more box compared with one triangle */
  BOX_COST = 1.2;

export const leafRef = (first, count) => (LEAF | ((count - 1) << 27) | first) >>> 0;

/* tri: 9 numbers per triangle. Returns the nodes and the order the triangles must be stored in. */
export function buildBVH(tri) {
  const n = tri.length / 9;
  if (!n || n > 1 << 22) throw new Error('This scene cannot be rendered.');
  const lo = new Float32Array(n * 3),
    hi = new Float32Array(n * 3),
    order = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    order[i] = i;
    for (let k = 0; k < 3; k++) {
      const a = tri[i * 9 + k],
        b = tri[i * 9 + 3 + k],
        c = tri[i * 9 + 6 + k];
      lo[i * 3 + k] = Math.min(a, b, c);
      hi[i * 3 + k] = Math.max(a, b, c);
    }
  }
  const nodes = new Float32Array(Math.max(1, n) * 16),
    refs = new Uint32Array(nodes.buffer);
  let used = 1,
    depth = 0;
  const box = (s, e) => {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let q = s; q < e; q++) {
      const i = order[q] * 3;
      for (let k = 0; k < 3; k++) {
        if (lo[i + k] < b[k]) b[k] = lo[i + k];
        if (hi[i + k] > b[k + 3]) b[k + 3] = hi[i + k];
      }
    }
    return b;
  };
  const cnt = new Uint32Array(BINS),
    bl = new Float32Array(BINS * 3),
    bh = new Float32Array(BINS * 3),
    cost = new Float32Array(BINS),
    acc = new Float32Array(6);
  const grow = (o) => {
    const x = acc[3] - acc[0],
      y = acc[4] - acc[1],
      z = acc[5] - acc[2];
    return o ? x * y + y * z + z * x : 0;
  };
  const add = (b) => {
    for (let k = 0; k < 3; k++) {
      if (bl[b * 3 + k] < acc[k]) acc[k] = bl[b * 3 + k];
      if (bh[b * 3 + k] > acc[k + 3]) acc[k + 3] = bh[b * 3 + k];
    }
  };
  const clear = () => acc.fill(Infinity, 0, 3).fill(-Infinity, 3, 6);
  /* Where to cut order[s..e): the middle after moving smaller ones to the front, or 0 for a leaf */
  function cut(s, e, b, deep) {
    const count = e - s;
    /* middles of the triangles */
    const c = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let q = s; q < e; q++) {
      const i = order[q] * 3;
      for (let k = 0; k < 3; k++) {
        const m = lo[i + k] + hi[i + k];
        if (m < c[k]) c[k] = m;
        if (m > c[k + 3]) c[k + 3] = m;
      }
    }
    let best = Infinity,
      ax = -1,
      at = 0;
    if (deep < SPLIT_EVENLY)
      for (let k = 0; k < 3; k++) {
        const w = c[k + 3] - c[k];
        if (!(w > 1e-6)) continue;
        const f = (BINS * 0.99999) / w;
        cnt.fill(0);
        bl.fill(Infinity);
        bh.fill(-Infinity);
        for (let q = s; q < e; q++) {
          const i = order[q] * 3,
            g = ((lo[i + k] + hi[i + k] - c[k]) * f) | 0;
          cnt[g]++;
          for (let j = 0; j < 3; j++) {
            if (lo[i + j] < bl[g * 3 + j]) bl[g * 3 + j] = lo[i + j];
            if (hi[i + j] > bh[g * 3 + j]) bh[g * 3 + j] = hi[i + j];
          }
        }
        clear();
        for (let g = 0, m = 0; g < BINS - 1; g++) {
          m += cnt[g];
          add(g);
          cost[g] = m * grow(m);
        }
        clear();
        for (let g = BINS - 1, m = 0; g > 0; g--) {
          m += cnt[g];
          add(g);
          const v = cost[g - 1] + m * grow(m);
          if (m && m < count && v < best) {
            best = v;
            ax = k;
            at = g / f + c[k];
          }
        }
      }
    const [x, y, z] = [b[3] - b[0], b[4] - b[1], b[5] - b[2]],
      area = x * y + y * z + z * x || 1e-9;
    if (count <= MAX_LEAF && !(best / area + BOX_COST < count)) return 0;
    let i = s;
    if (ax >= 0)
      for (let j = e - 1; ;) {
        while (i <= j && lo[order[i] * 3 + ax] + hi[order[i] * 3 + ax] < at) i++;
        while (i <= j && !(lo[order[j] * 3 + ax] + hi[order[j] * 3 + ax] < at)) j--;
        if (i >= j) break;
        [order[i], order[j]] = [order[j], order[i]];
      }
    if (i > s && i < e) return i;
    /* by count, along the longest side */
    const l = [0, 1, 2].reduce((p, k) => (c[k + 3] - c[k] > c[p + 3] - c[p] ? k : p), 0);
    order
      .subarray(s, e)
      .sort((p, q) => lo[p * 3 + l] + hi[p * 3 + l] - lo[q * 3 + l] - hi[q * 3 + l]);
    return (s + e) >> 1;
  }
  const put = (at, side, b, ref) => {
    const o = at * 16;
    for (let k = 0; k < 3; k++) {
      nodes[o + side * 8 + k] = b[k];
      nodes[o + side * 8 + 4 + k] = b[k + 3];
    }
    refs[o + 3 + side * 4] = ref;
  };
  /* The first node has the whole scene on one side and nothing on the other */
  put(0, 1, [1e30, 1e30, 1e30, 1e30, 1e30, 1e30], leafRef(0, 1));
  const todo = [[0, n, 0, 0, 0]];
  while (todo.length) {
    const [s, e, at, side, deep] = todo.pop(),
      b = box(s, e),
      m = cut(s, e, b, deep);
    if (deep > depth) depth = deep;
    if (!m) put(at, side, b, leafRef(s, e - s));
    else {
      const k = used++;
      put(at, side, b, k);
      todo.push([m, e, k, 1, deep + 1], [s, m, k, 0, deep + 1]);
    }
  }
  return { nodes: nodes.slice(0, used * 16), order, depth };
}
