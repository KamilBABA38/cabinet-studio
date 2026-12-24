/* Turns the meshes of the 3D scene into the lists the photo render keeps on the graphics card.
   Pure: runs in a worker, or directly where workers are not allowed. */
import { buildBVH } from './bvh.js';

const snorm = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767) & 0xffff;
/* A direction as two 16-bit numbers (octahedral), read back with unpack2x16snorm */
export function packDir(x, y, z) {
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / l,
    v = y / l;
  if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
  return (snorm(u) | (snorm(v) << 16)) >>> 0;
}

/* meshes: [{ pos, nrm?, uv?, idx?, m, mat }], plain arrays, m a column-major 4x4 matrix.
   Returns nodes (see bvh.js) and, in the order of the tree, 12 numbers per triangle twice:
   tris: corner + material, edge 1, edge 2. info: 3 normals + texture density, 3 texture places. */
export function pack(meshes) {
  let n = 0;
  for (const q of meshes) n += (q.idx ? q.idx.length : q.pos.length / 3) / 3;
  const P = new Float32Array(n * 9),
    N = new Uint32Array(n * 3),
    U = new Float32Array(n * 6),
    M = new Uint32Array(n);
  let t = 0;
  for (const { pos, nrm, uv, idx, m, mat } of meshes) {
    const count = idx ? idx.length : pos.length / 3,
      /* normals go through the inverse transpose: the cofactors of the 3x3 part */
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
      ];
    const flip = m[0] * c[0] + m[1] * c[1] + m[2] * c[2] < 0 ? -1 : 1;
    for (let i = 0; i + 2 < count; i += 3) {
      const p = t * 9;
      for (let k = 0; k < 3; k++) {
        const j = (idx ? idx[i + k] : i + k) * 3,
          x = pos[j],
          y = pos[j + 1],
          z = pos[j + 2];
        P[p + k * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
        P[p + k * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        P[p + k * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      }
      const ax = P[p + 3] - P[p],
        ay = P[p + 4] - P[p + 1],
        az = P[p + 5] - P[p + 2],
        bx = P[p + 6] - P[p],
        by = P[p + 7] - P[p + 1],
        bz = P[p + 8] - P[p + 2],
        gx = ay * bz - az * by,
        gy = az * bx - ax * bz,
        gz = ax * by - ay * bx;
      /* a triangle without a surface is never hit */
      if (!(gx * gx + gy * gy + gz * gz > 1e-14)) continue;
      for (let k = 0; k < 3; k++) {
        const v = idx ? idx[i + k] : i + k,
          j = v * 3;
        if (nrm) {
          const x = nrm[j] * flip,
            y = nrm[j + 1] * flip,
            z = nrm[j + 2] * flip;
          N[t * 3 + k] = packDir(
            c[0] * x + c[3] * y + c[6] * z,
            c[1] * x + c[4] * y + c[7] * z,
            c[2] * x + c[5] * y + c[8] * z,
          );
        } else N[t * 3 + k] = packDir(gx, gy, gz);
        if (uv) {
          U[t * 6 + k * 2] = uv[v * 2];
          U[t * 6 + k * 2 + 1] = uv[v * 2 + 1];
        }
      }
      M[t++] = mat;
    }
  }
  const { nodes, order, depth } = buildBVH(P.subarray(0, t * 9)),
    tris = new Float32Array(t * 12),
    info = new Float32Array(t * 12),
    ti = new Uint32Array(tris.buffer),
    ii = new Uint32Array(info.buffer);
  for (let o = 0; o < t; o++) {
    const i = order[o],
      p = i * 9,
      u = i * 6,
      q = o * 12;
    for (let k = 0; k < 3; k++) {
      tris[q + k] = P[p + k];
      tris[q + 4 + k] = P[p + 3 + k] - P[p + k];
      tris[q + 8 + k] = P[p + 6 + k] - P[p + k];
      ii[q + k] = N[i * 3 + k];
    }
    ti[q + 3] = M[i];
    const [ax, ay, az] = [tris[q + 4], tris[q + 5], tris[q + 6]],
      [bx, by, bz] = [tris[q + 8], tris[q + 9], tris[q + 10]],
      area = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx),
      tex = Math.abs(
        (U[u + 2] - U[u]) * (U[u + 5] - U[u + 1]) - (U[u + 4] - U[u]) * (U[u + 3] - U[u + 1]),
      );
    /* pictures per inch: which smaller copy of a texture is sharp enough */
    info[q + 3] = Math.sqrt(tex / area);
    for (let k = 0; k < 6; k++) info[q + 4 + k] = U[u + k];
  }
  return { nodes, tris, info, depth, count: t };
}
