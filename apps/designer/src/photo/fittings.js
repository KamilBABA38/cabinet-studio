/* Appliances, sinks, faucets and windows with the details that a photo shows. Our own shapes, of no
   particular make. Everything keeps the size of the item in the plan.
   kit: { bx, cyl, mats } from view3d.js: a box and a round bar in a group, and the materials.
   Local axes as in view3d.js: x to the right, y up, z to the front, back at -d/2. */
import * as T from 'three';

const mesh = (g, q, m, x = 0, y = 0, z = 0) => {
  const e = new T.Mesh(q, m);
  e.position.set(x, y, z);
  g.add(e);
  return e;
};
/* A shape turned around the upright axis; points are [radius, height] */
export const turned = (g, m, pts, x, y, z, n = 48) =>
  mesh(
    g,
    new T.LatheGeometry(
      pts.map((p) => new T.Vector2(...p)),
      n,
    ),
    m,
    x,
    y,
    z,
  );
/* A round bar that bends through points */
export const pipe = (g, m, pts, r, x = 0, y = 0, z = 0) =>
  mesh(
    g,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(
        pts.map((p) => new T.Vector3(...p)),
        false,
        'centripetal',
      ),
      72,
      r,
      20,
    ),
    m,
    x,
    y,
    z,
  );
/* Corners of a rectangle with round corners, seen from above; counterclockwise from the right */
export function rounded(x0, x1, z0, z1, r, n = 6) {
  const out = [];
  r = Math.min(r, (x1 - x0) / 2, (z1 - z0) / 2);
  for (const [cx, cz, a] of [
    [x1 - r, z1 - r, 0],
    [x0 + r, z1 - r, 1],
    [x0 + r, z0 + r, 2],
    [x1 - r, z0 + r, 3],
  ])
    for (let i = 0; i <= n; i++) {
      const t = ((a + i / n) * Math.PI) / 2;
      out.push([cx + r * Math.cos(t), cz + r * Math.sin(t)]);
    }
  return out;
}
/* A skin through rings of points that lie above each other, all with the same number of points */
function skin(g, m, rings, x = 0, y = 0, z = 0) {
  const n = rings[0].length,
    P = [],
    I = [];
  for (const q of rings) for (const p of q) P.push(...p);
  for (let k = 0; k + 1 < rings.length; k++)
    for (let i = 0; i < n; i++) {
      const a = k * n + i,
        b = k * n + ((i + 1) % n);
      /* seen from inside the bowl */
      I.push(a, a + n, b, b, a + n, b + n);
    }
  const q = new T.BufferGeometry();
  q.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  q.setIndex(I);
  q.computeVertexNormals();
  return mesh(g, q, m, x, y, z);
}

/* Sink bowl under the countertop. y: underside of the countertop; D: depth of the bowl */
export function sink(g, { mats }, m, x0, x1, z0, z1, y, D, r = 1.1) {
  const ring = (d, h, rr) => rounded(x0 + d, x1 - d, z0 + d, z1 - d, rr).map(([x, z]) => [x, h, z]),
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2,
    f = 0.9;
  /* rim, wall, round foot of the wall, floor that falls a little towards the drain */
  const rings = [ring(-0.8, y - 0.02, r + 0.8), ring(0, y - 0.02, r), ring(0.06, y - 0.12, r)];
  rings.push(ring(0.16, y - D + f, r));
  for (let i = 1; i <= 5; i++) {
    const a = ((i / 5) * Math.PI) / 2;
    rings.push(ring(0.16 + f * (1 - Math.cos(a)), y - D + f * (1 - Math.sin(a)), r + 0.3));
  }
  const n = rings[0].length;
  rings.push(
    Array.from({ length: n }, (_, i) => {
      const [x, , z] = rings.at(-1)[i],
        a = Math.atan2(z - cz, x - cx);
      return [cx + 1.75 * Math.cos(a), y - D - 0.18, cz + 1.75 * Math.sin(a)];
    }),
  );
  skin(g, m, rings);
  turned(
    g,
    mats.steel,
    [
      [1.85, 0.05],
      [1.7, 0.1],
      [1.45, 0.02],
      [1.35, -0.35],
      [0, -0.4],
    ],
    cx,
    y - D - 0.2,
    cz,
  );
  turned(
    g,
    mats.steel,
    [
      [1.2, 0],
      [1.1, 0.12],
      [0.5, 0.16],
      [0.42, 0.5],
      [0, 0.55],
    ],
    cx,
    y - D - 0.45,
    cz,
    32,
  );
}

/* Faucet with a high round neck and a spray head. z: its middle, k: scale */
export function faucet(g, { cyl }, m, y, z, k) {
  turned(
    g,
    m,
    [
      [1.15, 0],
      [1.15, 0.12],
      [1.02, 0.24],
      [0.86, 0.3],
      [0.8, 0.5],
      [0.8, 3.2 * Math.min(1, k * 1.4)],
      [0.74, 3.35 * Math.min(1, k * 1.4)],
      [0.5, 3.5 * Math.min(1, k * 1.4)],
    ],
    0,
    y,
    z,
  );
  const R = 3.9 * k,
    h = 11.5 * k,
    arc = Array.from({ length: 13 }, (_, i) => {
      const a = Math.PI * (i / 12) * 1.06;
      return [0, h + R * Math.sin(a), R * (1 - Math.cos(a))];
    });
  pipe(g, m, [[0, 1, 0], [0, h * 0.5, 0], [0, h * 0.92, 0], ...arc], 0.44, 0, y, z);
  const [, ey, ez] = arc.at(-1),
    head = new T.Group();
  head.position.set(0, y + ey, z + ez);
  head.rotation.x = 0.19;
  g.add(head);
  turned(
    head,
    m,
    [
      [0, -3.85 * k],
      [0.66, -3.85 * k],
      [0.68, -3.6 * k],
      [0.62, -3 * k],
      [0.6, -0.4],
      [0.56, 0],
      [0.44, 0.1],
    ],
    0,
    0,
    0,
    32,
  );
  /* lever on the right */
  cyl(g, m, 0.42, 0.9, 1.1, y + 2.2 * Math.min(1, k * 1.4), z, 'x');
  const l = cyl(g, m, 0.2, 3.1, 1.75, y + 2.2 * Math.min(1, k * 1.4) + 1.35, z);
  l.rotation.z = -0.22;
}

/* A round handle on two posts; w: its length, ax: 'x' lies, '' stands. z: the surface it stands on */
export function bar(g, { bx, cyl }, m, r, w, x, y, z, ax, out = 2.1) {
  cyl(g, m, r, w, x, y, z + out, ax);
  for (const s of [-1, 1]) {
    const q = s * (w / 2 - 1.6);
    bx(
      g,
      m,
      ...(ax ? [1.1, r * 1.5, out] : [r * 1.5, 1.1, out]),
      x + (ax ? q : 0),
      y + (ax ? 0 : q),
      z + out / 2,
    );
  }
}

/* Gas range: cast iron grates, burners, knobs, oven door with a window */
export function range(g, kit, w, h, d) {
  const { bx, cyl, mats } = kit,
    { steel, dark, iron } = mats,
    f = d / 2 - 1.4;
  /* body and toe space */
  bx(g, mats.body, w - 0.25, h - 4.4, d - 3.4, 0, (h - 4.4) / 2 + 3.6, -1.3);
  bx(g, dark, w - 1.5, 3.6, d - 6, 0, 1.8, -2);
  /* top: a steel tray with an enamel floor */
  bx(g, steel, w - 0.1, 1.1, d - 1.5, 0, h - 0.35, -0.75);
  bx(g, dark, w - 1.6, 0.1, d - 5.2, 0, h + 0.2, -0.3);
  bx(g, steel, w - 0.1, 1.5, 1.7, 0, h + 0.6, -d / 2 + 0.95);
  const gw = (w - 1.8) / Math.max(2, Math.round(w / 12)),
    n = Math.max(2, Math.round(w / 12)),
    zs = [-(d - 6.4) / 4 - 0.2, (d - 6.4) / 4 - 0.2],
    gd = d - 5.9;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * gw,
      y = h + 1.25,
      big = n > 2 && n % 2 && i === (n - 1) / 2;
    /* burners: ring, head, cap */
    for (const z of big ? [-0.2] : zs) {
      const r = big ? 2.1 : z < 0 === i % 2 < 1 ? 1.45 : 1.8;
      turned(
        g,
        iron,
        [
          [r + 0.35, 0],
          [r + 0.3, 0.35],
          [r - 0.1, 0.5],
          [0, 0.5],
        ],
        x,
        h + 0.25,
        z,
      );
      turned(
        g,
        iron,
        [
          [r + 0.05, 0],
          [r, 0.22],
          [r - 0.35, 0.3],
          [0, 0.3],
        ],
        x,
        h + 0.75,
        z,
      );
    }
    /* grate: frame, middle bar and fingers towards each burner */
    const b = (ww, dd, xx, zz, hh = 0.5) => bx(g, iron, ww, hh, dd, xx, y, zz);
    for (const s of [-1, 1]) {
      b(0.42, gd, x + s * (gw / 2 - 0.32), -0.3);
      b(gw - 0.6, 0.42, x, -0.3 + s * (gd / 2 - 0.2));
      for (const t of [-1, 1])
        bx(g, iron, 0.42, 1, 0.42, x + s * (gw / 2 - 0.32), h + 0.6, -0.3 + t * (gd / 2 - 0.2));
    }
    if (big) {
      for (const s of [-1, 1]) {
        b(gw / 2 - 1.9, 0.36, x + s * (gw / 4 + 0.65), -0.2);
        b(0.36, gd / 2 - 2, x, -0.3 + s * (gd / 4 + 0.75));
        b(gw - 0.7, 0.36, x, -0.3 + s * gd * 0.33);
      }
    } else {
      b(gw - 0.7, 0.42, x, -0.3);
      for (const z of zs)
        for (const s of [-1, 1]) {
          b(gw / 2 - 1.4, 0.36, x + s * (gw / 4 + 0.4), z);
          b(0.36, gd / 4 - 1.1, x, z + s * (gd / 8 + 0.35));
        }
    }
  }
  /* control panel with knobs */
  bx(g, steel, w - 0.1, 3.9, 2.2, 0, h - 2.9, f - 0.1);
  const k = w > 40 ? 7 : w > 32 ? 6 : 5;
  for (let i = 0; i < k; i++) {
    const q = new T.Group();
    q.position.set((i - (k - 1) / 2) * ((w - 5) / k) * 1.04, h - 2.9, f + 1);
    q.rotation.x = Math.PI / 2;
    g.add(q);
    turned(
      q,
      steel,
      [
        [1.15, 0],
        [1.12, 0.18],
        [0.98, 0.24],
      ],
      0,
      0,
      0,
      40,
    );
    turned(
      q,
      mats.knob,
      [
        [0.92, 0.12],
        [0.9, 0.9],
        [0.84, 1.2],
        [0.72, 1.28],
        [0, 1.28],
      ],
      0,
      0,
      0,
      40,
    );
    bx(q, steel, 0.1, 0.06, 0.62, 0, 1.29, -0.45);
  }
  /* oven door */
  const y1 = h - 5.3,
    y0 = 9.6,
    dh = y1 - y0;
  bx(g, dark, w - 0.7, h - 8, 0.6, 0, h / 2 + 0.6, f - 1);
  bx(g, steel, w - 0.3, dh, 1.6, 0, y0 + dh / 2, f + 0.2);
  bx(g, mats.dark, w - 7.4, dh - 8.6, 0.16, 0, y0 + dh / 2 - 1.3, f + 0.98);
  for (const s of [-1, 1]) {
    bx(g, steel, w - 7, 0.24, 0.2, 0, y0 + dh / 2 - 1.3 + s * (dh / 2 - 4.25), f + 1.04);
    bx(g, steel, 0.24, dh - 8.4, 0.2, s * (w / 2 - 3.65), y0 + dh / 2 - 1.3, f + 1.04);
  }
  bar(g, { bx, cyl }, steel, 0.46, w - 3.4, 0, y1 - 2.1, f + 1, 'x', 1.9);
  /* drawer */
  bx(g, steel, w - 0.3, 5.4, 1.6, 0, 6.5, f + 0.2);
}

export function dishwasher(g, kit, w, h, d) {
  const { bx, mats } = kit,
    f = d / 2;
  bx(g, mats.dark, w - 0.5, h - 4, d - 2, 0, h / 2 + 2, -1);
  bx(g, mats.steel, w - 0.3, h - 5, 1.1, 0, (h - 5) / 2 + 4.6, f - 0.5);
  bx(g, mats.dark, w - 0.5, 3.9, 0.5, 0, 2.1, f - 3);
  bar(g, kit, mats.steel, 0.42, w - 3, 0, h - 3.6, f + 0.05, 'x', 1.8);
}

/* French doors above a freezer drawer */
export function fridge(g, kit, w, h, d) {
  const { bx, mats } = kit,
    s = mats.steel,
    z = d / 2 - 1.4,
    gap = 0.22,
    dw = (w - 0.3 - gap) / 2,
    y0 = 26.6,
    top = h - 1.1;
  bx(g, mats.body, w - 0.4, h - 1.4, d - 3.2, 0, (h - 1.4) / 2 + 0.6, -1.6);
  bx(g, mats.dark, w - 1, h - 3, 0.7, 0, h / 2, z - 1.55);
  for (const k of [-1, 1]) {
    bx(g, s, dw, top - y0, 2.5, k * (dw / 2 + gap / 2), (top + y0) / 2, z);
    bar(
      g,
      kit,
      s,
      0.5,
      Math.min(32, (top - y0) * 0.72),
      k * 1.9,
      y0 + (top - y0) * 0.48,
      z + 1.2,
      '',
      2.2,
    );
    /* hinge covers */
    bx(g, mats.body, 3, 0.7, 2.6, k * (w / 2 - 2), h - 0.75, z - 0.6);
  }
  bx(g, s, w - 0.3, y0 - gap - 3.6, 2.5, 0, (y0 - gap + 3.6) / 2, z);
  bar(g, kit, s, 0.5, w - 6, 0, y0 - 3.4, z + 1.2, 'x', 2.2);
  bx(g, mats.dark, w - 1, 3, 1, 0, 1.9, z - 0.8);
}

/* Chimney hood */
export function hood(g, kit, w, h, d) {
  const { bx, mats } = kit,
    s = mats.steel,
    k = Math.min(8, h * 0.3),
    ring = (x, z0, z1, y) => [
      [x, y, z1],
      [-x, y, z1],
      [-x, y, z0],
      [x, y, z0],
    ];
  bx(g, s, w, 2.2, d, 0, 1.1, 0);
  /* sloping sides, each flat: rings with corners that are not shared */
  const a = ring(w / 2 - 0.05, -d / 2 + 0.05, d / 2 - 0.05, 2.15),
    b = ring(6, -d / 2 + 0.1, -d / 2 + 10.2, 2.2 + k);
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4,
      q = new T.BufferGeometry();
    q.setAttribute(
      'position',
      new T.Float32BufferAttribute([...a[i], ...b[i], ...a[n], ...a[n], ...b[i], ...b[n]], 3),
    );
    q.computeVertexNormals();
    mesh(g, q, s);
  }
  bx(g, s, 12, h - k - 2.2, 10, 0, (h + k + 2.2) / 2, -d / 2 + 5.15);
  /* filters and lamps underneath */
  bx(g, mats.body, w - 3, 0.1, d - 3, 0, -0.02, 0);
  for (const q of [-1, 1]) {
    bx(g, s, w / 2 - 3, 0.16, d - 6, (q * (w - 3)) / 4, -0.06, -0.8);
    turned(
      g,
      mats.lamp,
      [
        [0, 0],
        [1.1, 0],
      ],
      q * (w / 2 - 5),
      -0.12,
      d / 2 - 2.4,
      24,
    );
  }
  /* buttons */
  for (let i = -2; i <= 2; i++) kit.cyl(g, mats.dark, 0.24, 0.12, i * 1.3, 1.1, d / 2 + 0.03, 'z');
}

/* Sash window: two sashes, the upper one a little further out. o: its place in the wall */
export function sashes(g, { bx, mats }, { a, b, y0, y1, u }) {
  const m = mats.trim,
    w = b - a,
    h = y1 - y0,
    f = 1.1,
    mid = y0 + h / 2;
  /* frame */
  for (const x of [a + f / 2, b - f / 2]) bx(g, m, f, h, 3.4, x, y0 + h / 2, -2.6);
  bx(g, m, w, f, 3.4, u, y1 - f / 2, -2.6);
  bx(g, m, w, f, 3.4, u, y0 + f / 2, -2.6);
  const sash = (p, q, z) => {
    const s = 1.7,
      W = w - 2 * f;
    for (const x of [a + f + s / 2, b - f - s / 2]) bx(g, m, s, q - p, 1.2, x, (p + q) / 2, z);
    for (const y of [p + s / 2, q - s / 2]) bx(g, m, W - 2 * s, s, 1.2, u, y, z);
    bx(g, mats.gls, W - 2 * s, q - p - 2 * s, 0.12, u, (p + q) / 2, z);
  };
  sash(y0 + f, mid + 0.85, -2);
  sash(mid - 0.85, y1 - f, -3.3);
  /* lock */
  bx(g, mats.steel, 1.8, 0.35, 0.7, u, mid + 1.05, -1.7);
}
