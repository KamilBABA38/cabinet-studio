/* The solid shapes of the handles in the 3D view and in photos: our own designs. A shape stands (along
   y) in the middle of its place, on a surface at z = 0. Every shape is made once and shared. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const plain = (g) => (g.index ? g.toNonIndexed() : g);
const join = (parts) => {
  const g = mergeGeometries(parts.map(plain));
  for (const p of parts) p.dispose();
  return g;
};
const box = (w, h, d, x, y, z, r = 0.04) =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w * 0.45, h * 0.45, d * 0.45)).translate(x, y, z);
/* Turned around an axis: [radius, height] from the bottom up */
const turned = (points, n) =>
  new T.LatheGeometry(
    points.map(([r, y]) => new T.Vector2(r, y)),
    n,
  );
const curve = (points, steps) =>
  new T.SplineCurve(points.map((p) => new T.Vector2(...p)))
    .getPoints(steps)
    .map((p) => [Math.max(0, p.x), p.y]);
const out = (g) => g.rotateX(Math.PI / 2);

/* A foot on the front and a post on it, d high */
const post = (d, r, n) =>
  out(
    turned(
      [
        [0, 0],
        [r * 1.9, 0],
        [r * 1.9, 0.08],
        [r * 1.25, 0.2],
        [r, 0.36],
        [r, d],
        [0, d],
      ],
      n,
    ),
  );

/* A bin pull: a quarter of a rounded shell, open at the bottom, w wide */
function cup(w, fine) {
  const H = 1.45,
    D = 1,
    t = 0.09,
    NU = fine ? 40 : 20,
    NV = fine ? 16 : 8,
    /* fuller than a ball, as a pressed cup is */
    round = (v) => Math.sign(v) * Math.abs(v) ** 0.72,
    shell = (a, b, c) =>
      Array.from({ length: NU + 1 }, (_, i) => {
        const p = (i / NU - 0.5) * Math.PI;
        return Array.from({ length: NV + 1 }, (_, j) => {
          const q = (j / NV) * (Math.PI / 2),
            k = round(Math.cos(p));
          return [
            a * round(Math.sin(p)),
            b * k * round(Math.sin(q)) - H / 2,
            c * k * round(Math.cos(q)),
          ];
        });
      }),
    A = shell(w / 2, H, D),
    B = shell(w / 2 - t, H - t, D - t),
    P = [],
    I = [],
    sheet = (S, flip) => {
      const o = P.length / 3;
      P.push(...S.flat(2));
      for (let i = 0; i < S.length - 1; i++)
        for (let j = 0; j < S[0].length - 1; j++) {
          const a = o + i * S[0].length + j,
            b = a + S[0].length;
          I.push(...(flip ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1]));
        }
    };
  sheet(A, false);
  sheet(B, true);
  /* the rim at the bottom, between the two */
  sheet(
    A.map((q, i) => [B[i][0], q[0]]),
    false,
  );
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

const MAKE = {
  knob(l, fine) {
    const r = l / 2;
    return out(
      turned(
        [
          [0, 0],
          [0.36, 0],
          ...curve(
            [
              [0.36, 0.05],
              [0.2, 0.22],
              [0.19, 0.45],
              [r * 0.8, 0.68],
              [r, 0.86],
              [r * 0.86, 1.02],
              [r * 0.45, 1.12],
              [0, 1.14],
            ],
            fine ? 40 : 14,
          ),
        ],
        fine ? 40 : 20,
      ),
    );
  },
  cup,
  square(l) {
    const a = l / 2 - 0.17;
    return join([
      box(0.36, l, 0.34, 0, 0, 1.2, 0.03),
      ...[-a, a].map((y) => box(0.34, 0.34, 1.1, 0, y, 0.55, 0.03)),
    ]);
  },
  arch(l, fine) {
    const a = l / 2 - 0.2,
      path = new T.CatmullRomCurve3(
        Array.from({ length: 13 }, (_, i) => {
          const q = (i / 12) * Math.PI;
          return new T.Vector3(0, -a * Math.cos(q), 1.3 * Math.sin(q) ** 0.8);
        }),
      ),
      bow = new T.TubeGeometry(path, fine ? 48 : 20, 0.17, fine ? 14 : 8).scale(1.6, 1, 1);
    bow.computeVertexNormals();
    return join([
      bow,
      ...[-a, a].map((y) =>
        out(
          turned(
            [
              [0, 0],
              [0.36, 0],
              [0.36, 0.07],
              [0.28, 0.14],
              [0, 0.14],
            ],
            fine ? 28 : 16,
          ),
        ).translate(0, y, 0),
      ),
    ]);
  },
  trad(l, fine) {
    const a = l / 2,
      half = [
        [0.16, a * 0.72],
        [0.25, a * 0.76],
        [0.16, a * 0.8],
        [0.15, a * 0.86],
        [0.23, a * 0.94],
        [0.16, a * 0.99],
        [0, a],
      ],
      belly = curve(
        [
          [0.16, -a * 0.7],
          [0.21, -a * 0.35],
          [0.27, 0],
          [0.21, a * 0.35],
          [0.16, a * 0.7],
        ],
        fine ? 30 : 10,
      );
    return join([
      turned(
        [...half.toReversed().map(([r, y]) => [r, -y]), ...belly, ...half],
        fine ? 28 : 14,
      ).translate(0, 0, 1.15),
      ...[-a * 0.76, a * 0.76].map((y) => post(1.1, 0.14, fine ? 24 : 12).translate(0, y, 0)),
    ]);
  },
  /* a thin plate over the edge of the front, bent down before it. It stands at x = 0, the right edge */
  edge(l) {
    const t = 0.07;
    return join([
      box(t, l, 1.45, t / 2, 0, 0.72 - 0.75, 0.02),
      box(0.42, l, t, t - 0.21, 0, 0.7 - t / 2, 0.02),
    ]);
  },
};
const made = new Map();
/* The shape of kind 'knob', 'cup', 'square', 'arch', 'trad' or 'edge', l inches long */
export function handleShape(kind, l, fine) {
  const k = [kind, l.toFixed(2), fine].join();
  if (!made.has(k)) made.set(k, MAKE[kind](l, fine));
  return made.get(k);
}
