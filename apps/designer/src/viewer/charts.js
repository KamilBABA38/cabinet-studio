/* Where the light of every surface is kept. The page of a customer calculates the light once and keeps
   it in one large picture, the light map. This file cuts the shapes of the kitchen into flat pieces
   (charts) that lie side by side in it. Small and curved things get single points instead: every
   corner of theirs shows the light of the point next to it. Pure and unit-tested, and also used in a
   worker; lengths are inches. */
import { buildBVH } from '../photo/bvh.js';

/* A flat piece may be this uneven: rounded edges of a door lie on the same chart as the door */
const UNEVEN = 0.35,
  /* Shorter or narrower pieces get points */
  LONG = 3,
  NARROW = 0.7,
  /* Points for light stand this close, and so do the corners of long curved things */
  CELL = 2,
  EDGE = 8,
  /* Charts are calculated in tiles of this many dots, so that one step is never long */
  TILE = 32;

/* A list of numbers that grows */
class List {
  constructor(Kind, size = 1024) {
    this.a = new Kind(size);
    this.n = 0;
  }
  room(more) {
    if (this.n + more <= this.a.length) return;
    const a = new this.a.constructor(Math.max(this.a.length * 2, this.n + more));
    a.set(this.a);
    this.a = a;
  }
  add(...v) {
    this.room(v.length);
    for (let i = 0; i < v.length; i++) this.a[this.n++] = v[i];
  }
  get list() {
    return this.a.slice(0, this.n);
  }
}
/* Finds a number again: gives the value that was kept for it first, or keeps this one */
class Known {
  constructor(most) {
    const size = 1 << Math.ceil(Math.log2(Math.max(8, most * 2)));
    this.keys = new Float64Array(size).fill(-1);
    this.values = new Int32Array(size);
    this.mask = size - 1;
  }
  get(key, value) {
    let at = (Math.imul((key % 4294967291) | 0, 0x9e3779b1) ^ (key / 65536)) & this.mask;
    while (this.keys[at] !== -1) {
      if (this.keys[at] === key) return this.values[at];
      at = (at + 1) & this.mask;
    }
    this.keys[at] = key;
    this.values[at] = value;
    return value;
  }
}
/* Numbers per chart: width and height in dots, the middle of the first dot, the steps to the next ones
   across and down, the way it faces, 1 when the shape fills its rectangle */
export const CHART = 15;

/* One thing in the kitchen, such as a cabinet. meshes: [{ pos, nrm, uv, idx, m, start, count, flags }]
   with plain arrays, m a column-major 4x4 matrix, start and count the corners to use, flags see
   light.js. fine: dots per inch.
   Gives corners of their own for every chart, all in the room: pos, facing (direction, and 1 for a
   corner with a point), uv, chart, at (its place in the chart in dots), flags; idx; ends: where each
   mesh ends in idx; charts; and a search tree over the triangles that are in the way of light: nodes,
   order (triangles in the order of the tree). */
export function shape(meshes, fine = 1) {
  const o = {
      pos: new List(Float32Array),
      facing: new List(Int8Array),
      uv: new List(Float32Array),
      at: new List(Float32Array),
      chart: new List(Uint32Array),
      flags: new List(Uint8Array),
      idx: new List(Uint32Array),
      charts: new List(Float64Array),
    },
    ends = [];
  for (const m of meshes) {
    cut(m, fine, o);
    ends.push(o.idx.n);
  }
  const out = Object.fromEntries(Object.entries(o).map(([k, l]) => [k, l.list])),
    { idx, pos, flags } = out,
    solid = new Uint32Array(idx.length / 3);
  let n = 0;
  for (let t = 0; t < solid.length; t++) if (!(flags[idx[t * 3]] & 4)) solid[n++] = t;
  const tri = new Float32Array(n * 9);
  for (let t = 0; t < n; t++)
    for (let k = 0; k < 3; k++) {
      const v = idx[solid[t] * 3 + k] * 3;
      tri[t * 9 + k * 3] = pos[v];
      tri[t * 9 + k * 3 + 1] = pos[v + 1];
      tri[t * 9 + k * 3 + 2] = pos[v + 2];
    }
  const tree = n ? buildBVH(tri) : { nodes: new Float32Array(0), order: new Uint32Array(0) };
  return { ...out, ends, nodes: tree.nodes, order: tree.order.map((t) => solid[t]) };
}

const A = new Float64Array(3),
  B = new Float64Array(3);
function cut({ pos, nrm, uv, idx, m, start = 0, count = Infinity, flags = 0 }, fine, out) {
  const corners = pos.length / 3,
    tris = Math.floor(Math.min(count, (idx ? idx.length : corners) - start) / 3);
  if (tris < 1) return;
  const P = new Float64Array(corners * 3),
    N = new Float32Array(corners * 3),
    /* directions go through the inverse transpose: the cofactors of the 3x3 part */
    c = [
      m[5] * m[10] - m[6] * m[9],
      m[6] * m[8] - m[4] * m[10],
      m[4] * m[9] - m[5] * m[8],
      m[2] * m[9] - m[1] * m[10],
      m[0] * m[10] - m[2] * m[8],
      m[1] * m[8] - m[0] * m[9],
      m[1] * m[6] - m[2] * m[5],
      m[2] * m[4] - m[0] * m[6],
      m[0] * m[5] - m[1] * m[4],
    ],
    flip = m[0] * c[0] + m[1] * c[1] + m[2] * c[2] < 0 ? -1 : 1,
    axes = [0, 4, 8].map((k) => {
      const l = Math.hypot(m[k], m[k + 1], m[k + 2]) || 1;
      return [m[k] / l, m[k + 1] / l, m[k + 2] / l];
    });
  let [lx, ly, lz] = [Infinity, Infinity, Infinity];
  for (let i = 0; i < corners * 3; i += 3) {
    const x = pos[i],
      y = pos[i + 1],
      z = pos[i + 2];
    P[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
    P[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    P[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    lx = Math.min(lx, P[i]);
    ly = Math.min(ly, P[i + 1]);
    lz = Math.min(lz, P[i + 2]);
    if (!nrm) continue;
    const a = nrm[i] * flip,
      b = nrm[i + 1] * flip,
      d = nrm[i + 2] * flip,
      nx = c[0] * a + c[3] * b + c[6] * d,
      ny = c[1] * a + c[4] * b + c[7] * d,
      nz = c[2] * a + c[5] * b + c[8] * d,
      l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    N[i] = nx / l;
    N[i + 1] = ny / l;
    N[i + 2] = nz / l;
  }
  const corner = idx ? (t, k) => idx[start + t * 3 + k] : (t, k) => start + t * 3 + k;

  /* Triangles that touch and face the same side belong together */
  const side = new Int8Array(tris).fill(-1),
    normal = new Float64Array(tris * 3),
    boss = new Int32Array(tris),
    find = (t) => {
      while (boss[t] !== t) t = boss[t] = boss[boss[t]];
      return t;
    },
    seen = new Known(tris * 3);
  for (let t = 0; t < tris; t++) {
    boss[t] = t;
    const a = corner(t, 0) * 3,
      b = corner(t, 1) * 3,
      d = corner(t, 2) * 3,
      ax = P[b] - P[a],
      ay = P[b + 1] - P[a + 1],
      az = P[b + 2] - P[a + 2],
      bx = P[d] - P[a],
      by = P[d + 1] - P[a + 1],
      bz = P[d + 2] - P[a + 2],
      nx = ay * bz - az * by,
      ny = az * bx - ax * bz,
      nz = ax * by - ay * bx,
      l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (!(l > 1e-9)) continue;
    let s = 0,
      most = -1;
    for (let k = 0; k < 3; k++) {
      const v = (nx * axes[k][0] + ny * axes[k][1] + nz * axes[k][2]) / l,
        /* the same choice on every computer when two are as good */
        size = Math.abs(v) - k * 1e-3;
      if (size > most) {
        most = size;
        s = k * 2 + (v < 0 ? 1 : 0);
      }
    }
    side[t] = s;
    normal[t * 3] = nx;
    normal[t * 3 + 1] = ny;
    normal[t * 3 + 2] = nz;
    for (let k = 0; k < 3; k++) {
      const p = k === 0 ? a : k === 1 ? b : d,
        key =
          ((Math.round((P[p] - lx) * 64) * 65536 + Math.round((P[p + 1] - ly) * 64)) * 65536 +
            Math.round((P[p + 2] - lz) * 64)) *
            6 +
          s,
        other = seen.get(key, t);
      if (other !== t) boss[find(t)] = find(other);
    }
  }
  /* the triangles of every group, one after the other */
  const size = new Int32Array(tris + 1);
  for (let t = 0; t < tris; t++) if (side[t] >= 0) size[find(t) + 1]++;
  for (let t = 0; t < tris; t++) size[t + 1] += size[t];
  const list = new Int32Array(size[tris]),
    next = size.slice();
  for (let t = 0; t < tris; t++) if (side[t] >= 0) list[next[find(t)]++] = t;

  /* corners that were made already, for a chart and for points */
  const made = new Int32Array(corners),
    forGroup = new Int32Array(corners).fill(-1),
    cells = new Known(tris * 3),
    pointMade = new Known(tris * 3),
    points = [],
    firstChart = out.charts.n / CHART,
    firstMade = out.chart.n;
  const put = (x, y, z, nx, ny, nz, u, v, chart, a, b, point) => {
    const { pos, facing, uv, at, flags: f } = out;
    pos.add(x, y, z);
    facing.add(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127), point ? 127 : 0);
    uv.add(u, v);
    at.add(a, b);
    f.add(flags | (point ? 2 : 0));
    out.chart.add(chart);
    return out.chart.n - 1;
  };
  for (let g = 0; g < tris; g++) {
    const from = size[g],
      to = size[g + 1];
    if (from === to) continue;
    const s = side[list[from]],
      flat = plane(from, to, s);
    if (flat) {
      const { u, v, n, lo, len, w, h, id } = flat;
      for (let q = from; q < to; q++)
        for (let k = 0; k < 3; k++) {
          const i = corner(list[q], k),
            j = i * 3;
          if (forGroup[i] !== g) {
            forGroup[i] = g;
            const [x, y, z] = [P[j], P[j + 1], P[j + 2]],
              a = (x * u[0] + y * u[1] + z * u[2] - lo[0]) / len[0],
              b = (x * v[0] + y * v[1] + z * v[2] - lo[1]) / len[1],
              d = nrm ? N.subarray(j, j + 3) : n;
            made[i] = put(
              ...[x, y, z, d[0], d[1], d[2]],
              ...[uv ? uv[i * 2] : 0, uv ? uv[i * 2 + 1] : 0],
              ...[id, 0.5 + a * (w - 1), 0.5 + b * (h - 1), false],
            );
          }
          out.idx.add(made[i]);
        }
      continue;
    }
    for (let q = from; q < to; q++) {
      const t = list[q],
        tri = [];
      let long = false;
      for (let k = 0; k < 3; k++) {
        const i = corner(t, k),
          p = i * 3,
          e = corner(t, (k + 1) % 3) * 3;
        if (
          (P[p] - P[e]) ** 2 + (P[p + 1] - P[e + 1]) ** 2 + (P[p + 2] - P[e + 2]) ** 2 >
          EDGE ** 2
        )
          long = true;
        tri.push(i);
      }
      if (!long && nrm) {
        for (const i of tri) {
          const j = i * 3,
            id = point(P[j], P[j + 1], P[j + 2], N[j], N[j + 1], N[j + 2], g),
            old = pointMade.get(i * tris + g, out.chart.n);
          out.idx.add(
            old < out.chart.n
              ? old
              : put(
                  ...[P[j], P[j + 1], P[j + 2], N[j], N[j + 1], N[j + 2]],
                  ...[uv ? uv[i * 2] : 0, uv ? uv[i * 2 + 1] : 0, id, 0.5, 0.5, true],
                ),
          );
        }
        continue;
      }
      const l = Math.hypot(normal[t * 3], normal[t * 3 + 1], normal[t * 3 + 2]),
        whole = tri.map((i) => [
          ...P.subarray(i * 3, i * 3 + 3),
          ...(nrm
            ? N.subarray(i * 3, i * 3 + 3)
            : [normal[t * 3] / l, normal[t * 3 + 1] / l, normal[t * 3 + 2] / l]),
          ...(uv ? [uv[i * 2], uv[i * 2 + 1]] : [0, 0]),
        ]);
      short(whole, (three) => {
        for (const p of three)
          out.idx.add(put(...p, point(p[0], p[1], p[2], p[3], p[4], p[5], g), 0.5, 0.5, true));
      });
    }
  }
  /* a point is in the middle of its corners, but as far out as the outermost: never inside a ball */
  const byChart = new Map(points.map((p) => [p[0], p]));
  for (const p of points) {
    const l = Math.hypot(p[4], p[5], p[6]) || 1;
    for (let k = 1; k < 4; k++) {
      p[k] /= p[7];
      p[k + 3] /= l;
    }
    p[7] = 0;
  }
  for (let i = firstMade; i < out.chart.n; i++) {
    const p = out.chart.a[i] >= firstChart && byChart.get(out.chart.a[i]);
    if (!p) continue;
    const q = out.pos.a;
    p[7] = Math.max(
      p[7],
      (q[i * 3] - p[1]) * p[4] + (q[i * 3 + 1] - p[2]) * p[5] + (q[i * 3 + 2] - p[3]) * p[6],
    );
  }
  for (const [c, ...p] of points)
    for (let k = 0; k < 3; k++) {
      out.charts.a[c * CHART + 2 + k] = p[k] + p[k + 3] * p[6];
      out.charts.a[c * CHART + 11 + k] = p[k + 3];
    }

  /* The chart of a group of triangles, or null when they are too small or not flat */
  function plane(from, to, s) {
    const n = A.fill(0);
    for (let q = from; q < to; q++) for (let k = 0; k < 3; k++) n[k] += normal[list[q] * 3 + k];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    for (let k = 0; k < 3; k++) n[k] /= l;
    const axis = axes[((s >> 1) + 1) % 3],
      d = axis[0] * n[0] + axis[1] * n[1] + axis[2] * n[2],
      u = B;
    for (let k = 0; k < 3; k++) u[k] = axis[k] - n[k] * d;
    const ul = Math.hypot(u[0], u[1], u[2]) || 1;
    for (let k = 0; k < 3; k++) u[k] /= ul;
    const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]],
      lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity],
      dirs = [u, v, n];
    let area = 0;
    for (let q = from; q < to; q++) {
      const t = list[q];
      area +=
        Math.abs(normal[t * 3] * n[0] + normal[t * 3 + 1] * n[1] + normal[t * 3 + 2] * n[2]) / 2;
      for (let k = 0; k < 3; k++) {
        const i = corner(t, k) * 3;
        for (let j = 0; j < 3; j++) {
          const e = P[i] * dirs[j][0] + P[i + 1] * dirs[j][1] + P[i + 2] * dirs[j][2];
          if (e < lo[j]) lo[j] = e;
          if (e > hi[j]) hi[j] = e;
        }
      }
      if (hi[2] - lo[2] > UNEVEN) return null;
    }
    const a = hi[0] - lo[0],
      b = hi[1] - lo[1];
    if (Math.max(a, b) < LONG || Math.min(a, b) < NARROW) return null;
    const w = Math.max(2, Math.ceil(a * fine) + 1),
      h = Math.max(2, Math.ceil(b * fine) + 1),
      id = out.charts.n / CHART,
      p = [0, 1, 2].map((k) => u[k] * lo[0] + v[k] * lo[1] + n[k] * hi[2]);
    out.charts.add(
      ...[w, h, ...p],
      ...[0, 1, 2].map((k) => (u[k] * a) / (w - 1)),
      ...[0, 1, 2].map((k) => (v[k] * b) / (h - 1)),
      ...[n[0], n[1], n[2], area > a * b * 0.97 ? 1 : 0],
    );
    return { u: [...u], v, n: [...n], lo, len: [a, b], w, h, id };
  }
  /* The point for light next to a corner */
  function point(x, y, z, nx, ny, nz, g) {
    const cell = (v) => Math.floor(v / CELL + 0.25),
      /* the inside and the outside of a thin vase are different groups */
      key = ((cell(x - lx) * 512 + cell(y - ly)) * 512 + cell(z - lz)) * tris + g,
      n = cells.get(key, points.length);
    if (n === points.length) {
      points.push([out.charts.n / CHART, 0, 0, 0, 0, 0, 0, 0]);
      out.charts.add(1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
    }
    const p = points[n];
    p[1] += x;
    p[2] += y;
    p[3] += z;
    p[4] += nx;
    p[5] += ny;
    p[6] += nz;
    p[7]++;
    return p[0];
  }
}

/* Halves the sides of a triangle until none is longer than EDGE. Neighbours are cut at the same places.
   A corner: place, direction, place in the texture. */
function short(tri, give) {
  let far = EDGE * EDGE,
    side = -1;
  for (let k = 0; k < 3; k++) {
    const p = tri[k],
      q = tri[(k + 1) % 3],
      l = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
    if (l > far) [far, side] = [l, k];
  }
  if (side < 0) {
    give(tri);
    return;
  }
  const [a, b, c] = [tri[side], tri[(side + 1) % 3], tri[(side + 2) % 3]],
    half = a.map((x, k) => (x + b[k]) / 2),
    l = Math.hypot(half[3], half[4], half[5]) || 1;
  for (const k of [3, 4, 5]) half[k] /= l;
  short([a, half, c], give);
  short([half, b, c], give);
}

/* Places for charts in the light map: rows that are filled from the left */
export class Shelves {
  constructor(w, h) {
    Object.assign(this, { w, h, top: 0, rows: new Map() });
  }
  /* Gives [x, y] or null when it is full */
  put(w, h) {
    if (w > this.w) return null;
    /* a row may be a little higher than what stands in it */
    for (let k = h; k <= Math.floor(h * 1.3); k++)
      for (const r of this.rows.get(k) ?? []) {
        if (r.x + w > this.w) continue;
        r.x += w;
        return [r.x - w, r.y];
      }
    if (this.top + h > this.h) return null;
    /* full rows are not looked at again */
    const open = (this.rows.get(h) ?? []).filter((r) => r.x < this.w - 1).slice(-4);
    this.rows.set(h, [...open, { x: w, y: this.top }]);
    this.top += h;
    return [0, this.top - h];
  }
}

/* The tiles of chart c of a list that lies at (x, y): 24 numbers each, as light.js gives them to the
   graphics card: tile, whole chart, start + whole, du, dv, direction */
export const NUMBERS = 24;
export function tiles(charts, c, x, y, out) {
  const [w, h, ox, oy, oz, ax, ay, az, bx, by, bz, nx, ny, nz, whole] = charts.subarray(
    c * CHART,
    (c + 1) * CHART,
  );
  for (let j = 0; j < h; j += TILE)
    for (let i = 0; i < w; i += TILE)
      out.push(
        ...[x + i, y + j, Math.min(TILE, w - i), Math.min(TILE, h - j), x, y, w, h],
        ...[ox, oy, oz, whole, ax, ay, az, 0, bx, by, bz, 0, nx, ny, nz, 0],
      );
  return out;
}
