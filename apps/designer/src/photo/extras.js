/* Small things that make a room look lived in, made in code. They are only in photos with decor and
   never in the price list. Each function gives a group that stands on y = 0, back towards -z. */
import * as T from 'three';
import { pipe, turned } from './fittings.js';

const paint = (o, photo) => {
  const m = new T.MeshPhysicalMaterial(o);
  m.userData.photo = photo;
  return m;
};

/* Lets a ball fall onto things. at(x, z): height of the surface there or -Infinity, balls: [x, y, z, r]
   that lie there already. Gives the height of its middle, or null when it would fall past everything. */
export function drop(x, z, r, at, balls = []) {
  let y = -Infinity;
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      const a = (i / 3) * r,
        b = (j / 3) * r,
        q = r * r - a * a - b * b;
      if (q >= 0) y = Math.max(y, at(x + a, z + b) + Math.sqrt(q));
    }
  for (const [bx, by, bz, br] of balls) {
    const q = (r + br) ** 2 - (x - bx) ** 2 - (z - bz) ** 2;
    if (q > 0) y = Math.max(y, by + Math.sqrt(q));
  }
  return Number.isFinite(y) ? y : null;
}

/* Soap bottle with a pump */
export function soap(metal) {
  const g = new T.Group(),
    glass = paint({ color: '#3d2413', roughness: 0.12 }),
    label = paint({ color: '#efece4', roughness: 0.7 });
  turned(
    g,
    glass,
    [
      [0, 0],
      [1.2, 0],
      [1.32, 0.12],
      [1.32, 4.3],
      [1.15, 4.9],
      [0.6, 5.25],
      [0.55, 5.6],
    ],
    0,
    0,
    0,
  );
  turned(
    g,
    label,
    [
      [1.335, 1.2],
      [1.335, 3.6],
    ],
    0,
    0,
    0,
  );
  turned(
    g,
    metal,
    [
      [0.66, 5.5],
      [0.66, 6.1],
      [0.24, 6.2],
      [0.2, 7.1],
      [0.42, 7.15],
      [0.42, 7.5],
      [0, 7.55],
    ],
    0,
    0,
    0,
  );
  pipe(
    g,
    metal,
    [
      [0, 7.32, 0],
      [0, 7.36, 0.9],
      [0, 7.15, 1.7],
    ],
    0.17,
  );
  return g;
}

/* Stoneware jar with wooden spoons */
export function spoons() {
  const g = new T.Group(),
    clay = paint({ color: '#d9d4c8', roughness: 0.55 }),
    wood = [
      paint({ color: '#a9794a', roughness: 0.6 }),
      paint({ color: '#c39a68', roughness: 0.62 }),
      paint({ color: '#7d5431', roughness: 0.58 }),
    ];
  turned(
    g,
    clay,
    [
      [0, 0],
      [1.9, 0],
      [2.15, 0.2],
      [2.2, 5.6],
      [2.1, 5.8],
      [1.95, 5.6],
      [1.95, 0.6],
      [0, 0.6],
    ],
    0,
    0,
    0,
  );
  [
    [-0.8, 0.3, -0.16, 0.1, 12],
    [0.7, -0.4, 0.13, -0.09, 12.6],
    [0.2, 0.8, 0.05, 0.17, 11.2],
    [-0.3, -0.8, -0.06, -0.15, 11.7],
  ].forEach(([x, z, a, b, l], k) => {
    const s = new T.Group(),
      m = wood[k % 3];
    s.position.set(x, 0.7, z);
    s.rotation.set(b, k * 1.7, -a);
    g.add(s);
    pipe(
      s,
      m,
      [
        [0, 0, 0],
        [0, l * 0.5, 0.05],
        [0, l - 1.6, 0],
      ],
      0.2,
    );
    const e = new T.Mesh(new T.SphereGeometry(1, 24, 16), m);
    e.scale.set(k === 1 ? 1.05 : 0.85, 1.4, k === 1 ? 0.12 : 0.24);
    e.position.y = l - 0.6;
    s.add(e);
  });
  return g;
}

/* Wall mirror with a thin frame. Its back is at z = 0 and its middle at y = 0. */
export function mirror(w, h, metal) {
  const g = new T.Group(),
    s = new T.Shape(),
    r = 1.2,
    round = (p, a, b, q) => {
      p.moveTo(-a + q, -b);
      p.lineTo(a - q, -b);
      p.absarc(a - q, -b + q, q, -Math.PI / 2, 0);
      p.absarc(a - q, b - q, q, 0, Math.PI / 2);
      p.absarc(-a + q, b - q, q, Math.PI / 2, Math.PI);
      p.absarc(-a + q, -b + q, q, Math.PI, Math.PI * 1.5);
      return p;
    };
  round(s, w / 2, h / 2, r);
  s.holes.push(round(new T.Path(), w / 2 - 0.6, h / 2 - 0.6, r - 0.5));
  g.add(
    new T.Mesh(
      new T.ExtrudeGeometry(s, {
        depth: 0.95,
        bevelSize: 0.06,
        bevelThickness: 0.06,
        bevelSegments: 2,
      }),
      metal,
    ),
  );
  const m = new T.Mesh(
    new T.PlaneGeometry(w - 1, h - 1),
    paint({ color: '#f1f4f3', metalness: 1, roughness: 0.02 }),
  );
  m.position.z = 0.55;
  g.add(m);
  return g;
}

/* A towel that hangs over a bar: two layers with soft folds. Middle of the bar at 0, 0, 0. */
export function towel(w, front, back, color) {
  const nx = 60,
    ny = 80,
    r = 0.55,
    all = front + back + Math.PI * r,
    P = [],
    U = [],
    I = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const u = i / nx - 0.5,
        s = (j / ny) * all;
      let y, z;
      if (s < front) {
        y = -(front - s);
        z = r;
      } else if (s < front + Math.PI * r) {
        const a = (s - front) / r;
        y = r * Math.sin(a);
        z = r * Math.cos(a);
      } else {
        y = -(s - front - Math.PI * r);
        z = -r;
      }
      const low = Math.min(1, Math.max(0, -y / 9)),
        side = z > 0 ? 1 : -0.4;
      z += side * low * (0.34 * Math.sin(u * 17 + 0.6) + 0.16 * Math.sin(u * 31 + y * 0.12));
      P.push(u * w * (1 - 0.05 * low), y, z);
      U.push(u * 6, s / 6);
    }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      I.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
    }
  const q = new T.BufferGeometry();
  q.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  q.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
  q.setIndex(I);
  q.computeVertexNormals();
  return new T.Mesh(q, paint({ color, roughness: 0.95 }, { shine: 0.02 }));
}
