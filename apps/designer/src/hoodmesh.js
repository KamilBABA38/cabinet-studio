/* A wood hood in 3D: the parts of woodhoods.js as meshes. The 3D view, photos and the page of a
   customer all use it. */
import * as T from 'three';
import { partsOf } from './woodhoods.js';

const less = (a, b) => a.map((v, k) => v - b[k]),
  cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit = (v) => {
    const l = Math.hypot(...v) || 1;
    return v.map((q) => q / l);
  };

/* Triangles with flat pictures: a corner is [place, direction, across the grain, along the grain] */
function surface(size, shift) {
  const P = [],
    N = [],
    U = [],
    put = ([p, n, u, v]) => {
      P.push(...p);
      N.push(...n);
      U.push(u / size[0] + shift[0], v / size[1] + shift[1]);
    };
  return {
    /* a, b, c, d around the quad; it faces the way the directions of its corners say */
    quad(a, b, c, d) {
      const out = dot(cross(less(b[0], a[0]), less(c[0], a[0])), a[1]) > 0;
      for (const q of out ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) put(q);
    },
    done() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
      return g;
    },
  };
}
const grain = (dir, x, y) => (dir === 'along' ? [y, x] : [x, y]);

/* Rings on top of each other: four sides, a top and a bottom. The grain follows the slope. */
function loft({ rings, soft, dir }, size, shift) {
  const s = surface(size, shift);
  for (const [axis, side] of [
    ['z', 1],
    ['z', 0],
    ['x', 1],
    ['x', 0],
  ]) {
    const front = axis === 'z',
      /* the two ends of ring r on this side, and how far it is along the slope */
      ends = (r) =>
        front
          ? [r.x0, r.x1].map((x) => [x, r.y, side ? r.z1 : r.z0])
          : [r.z0, r.z1].map((z) => [side ? r.x1 : r.x0, r.y, z]),
      out = (r) => (front ? (side ? r.z1 : r.z0) : side ? r.x1 : r.x0),
      flat = rings.slice(1).map((r, k) => {
        const q = rings[k],
          tilt = (side ? 1 : -1) * (out(q) - out(r)),
          n = unit([side ? 1 : -1, tilt / (r.y - q.y)]);
        return front ? [0, n[1], n[0]] : [n[0], n[1], 0];
      }),
      way = (k, j) =>
        soft && flat[j] && k !== j ? unit(flat[k].map((v, a) => v + flat[j][a])) : flat[k];
    let up = 0;
    for (let k = 0; k + 1 < rings.length; k++) {
      const [q, r] = [rings[k], rings[k + 1]],
        next = up + Math.hypot(r.y - q.y, out(r) - out(q)),
        at = (p, n, v) => [p, n, ...grain(dir, front ? p[0] : p[2], v)],
        [a, b] = ends(q),
        [c, d] = ends(r),
        lo = way(k, k - 1),
        hi = way(k, k + 1);
      s.quad(at(a, lo, up), at(b, lo, up), at(d, hi, next), at(c, hi, next));
      up = next;
    }
  }
  for (const [r, n] of [
    [rings[0], -1],
    [rings.at(-1), 1],
  ]) {
    const at = (x, z) => [[x, r.y, z], [0, n, 0], ...grain(dir, x, z)];
    s.quad(at(r.x0, r.z0), at(r.x1, r.z0), at(r.x1, r.z1), at(r.x0, r.z1));
  }
  return s.done();
}

/* An outline with a thickness. Seen from the front it lies in x and y, from the side in z and y. */
function slab(p, size, shift) {
  const side = p.k === 'side',
    [from, to] = side ? [p.x0, p.x1] : [p.z0, p.z1],
    g = new T.ExtrudeGeometry(new T.Shape(p.pts.map((q) => new T.Vector2(...q))), {
      depth: to - from,
      bevelEnabled: false,
    }),
    at = g.attributes.position,
    n = g.attributes.normal,
    [dx, dy] = p.dir;
  for (let k = 0; k < at.count; k++) {
    const x = at.getX(k),
      y = at.getY(k),
      z = at.getZ(k),
      edge = Math.abs(n.getZ(k)) < 0.5,
      along = x * dx + y * dy,
      across = edge ? z : x * dy - y * dx;
    g.attributes.uv.setXY(k, across / size[0] + shift[0], along / size[1] + shift[1]);
  }
  if (side) {
    g.rotateY(-Math.PI / 2);
    g.translate(to, 0, 0);
  } else g.translate(0, 0, from);
  return g;
}

/* The steel part from below: two filters, and the lamps that only a photo shows */
function fan(g, { bx, cyl, mats, fine }, p) {
  const w = p.x1 - p.x0,
    d = p.z1 - p.z0,
    z = (p.z0 + p.z1) / 2;
  bx(g, mats.steel, w, 0.12, d, 0, p.y - 0.06, z);
  for (const q of [-1, 1]) {
    bx(
      g,
      fine ? mats.body : mats.dark,
      w / 2 - 1.6,
      0.1,
      d * 0.68,
      (q * w) / 4,
      p.y - 0.16,
      z - d * 0.1,
    );
    if (!fine) continue;
    for (let k = -4; k <= 4; k++)
      bx(
        g,
        mats.steel,
        w / 2 - 2.4,
        0.08,
        d * 0.03,
        (q * w) / 4,
        p.y - 0.24,
        z - d * 0.1 + k * d * 0.07,
      );
    cyl(g, mats.lamp, 1.1, 0.1, (q * w) / 3.2, p.y - 0.15, p.z1 - d * 0.1);
  }
}

/* g: the group of item i, whose middle is at 0 and whose back is at -d / 2.
   kit: { bx, cyl, mats, fine, rand } of the 3D view, body and band: the materials */
export function woodHood(g, i, kit, { body, band }) {
  const q = new T.Group();
  q.position.z = -i.d / 2;
  g.add(q);
  for (const p of partsOf(i)) {
    if (p.k === 'insert') {
      fan(q, kit, p);
      continue;
    }
    const m = p.m === 'band' ? band : body;
    if (p.k === 'box') {
      const [w, h, d] = less(p.b, p.a),
        [x, y, z] = p.a.map((v, k) => (v + p.b[k]) / 2);
      kit.bx(q, m, w, h, d, x, y, z, p.dir === 'along');
      continue;
    }
    const size = m.userData.s,
      shift = [kit.rand(), kit.rand()],
      e = new T.Mesh(p.k === 'loft' ? loft(p, size, shift) : slab(p, size, shift), m);
    e.castShadow = e.receiveShadow = true;
    q.add(e);
  }
}
