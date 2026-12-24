/* The shape of a countertop's edge. Inches; pure and unit-tested. */
/* The names that the user chooses from. 'eased' is the standard one: hardly rounded. */
export const EDGES = {
  eased: 'Eased',
  bevel: 'Beveled',
  round: 'Quarter round',
  half: 'Half bullnose',
  full: 'Full bullnose',
  ogee: 'Ogee',
};
/* A quarter of a circle in steps: f(sin, cos) gives the point */
const quarter = (n, f) =>
  Array.from({ length: n + 1 }, (_, k) => {
    const t = (k / n) * (Math.PI / 2);
    return f(Math.sin(t), Math.cos(t));
  });
/* From the top surface down to the bottom one: [distance from the outermost line, depth below the top] */
export function edgeProfile(kind, th) {
  if (kind === 'bevel') {
    const s = Math.min(0.4, th * 0.4);
    return [
      [s, 0],
      [0, s],
      [0, th],
    ];
  }
  if (kind === 'full') {
    const r = th / 2;
    return [
      ...quarter(8, (s, c) => [r * (1 - s), r * (1 - c)]),
      ...quarter(8, (s, c) => [r * (1 - c), r * (1 + s)]).slice(1),
    ];
  }
  if (kind === 'ogee') {
    /* a small step, a hollow and a round */
    const t = Math.min(th, 1.5),
      a = t * 0.06,
      b = t * 0.26,
      c = t * 0.3;
    return [
      [b + c, 0],
      ...quarter(7, (s, k) => [c + b * k, a + b * s]),
      ...quarter(7, (s, k) => [c * (1 - s), a + b + c * (1 - k)]).slice(1),
      [0, th],
    ];
  }
  const r =
    kind === 'round' ? Math.min(0.5, th * 0.45) : kind === 'half' ? Math.min(th * 0.94, 2) : 0.13;
  return [...quarter(kind === 'eased' ? 2 : 9, (s, c) => [r * (1 - s), r * (1 - c)]), [0, th]];
}
/* The strips between the points of a profile. n and m: which way the surface faces at the upper and the
   lower end, as [outwards, up]; the same in both strips where the edge is smooth. */
export function edgeStrips(p) {
  const face = p.slice(1).map((q, k) => {
      const x = p[k][0] - q[0],
        y = p[k][1] - q[1],
        l = Math.hypot(x, y);
      return [-y / l, x / l];
    }),
    meet = (a, b) => {
      if (!a || !b || a[0] * b[0] + a[1] * b[1] < 0.8) return null;
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
      return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
    };
  return face.map((f, k) => ({
    k,
    n: meet(face[k - 1], f) ?? f,
    m: meet(f, face[k + 1]) ?? f,
  }));
}
