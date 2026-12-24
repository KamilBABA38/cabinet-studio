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
/* The sides of the outline p, with the inside on the right of n: { a, b, n, open }. open(x, y) tells whether
   nothing stands at a point, asked half an inch outside. With `cut` a side that is open for only a part of
   its length becomes several sides, and between them comes one without length. Its shape runs into the
   covered part, so it is mitred with the edge of the countertop that stands there. */
export function edgeSides(p, open, cut = false) {
  const out = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
      n = [t[1], -t[0]],
      on = (s) => [a[0] + t[0] * s, a[1] + t[1] * s],
      free = (s) => {
        const [x, y] = on(s);
        return !!open(x + n[0] * 0.5, y + n[1] * 0.5);
      },
      END = 0.1;
    if (!cut || l < 1) return void out.push({ a, b, n, open: free(l / 2) });
    const steps = Math.ceil(l);
    let from = a,
      s0 = END,
      was = free(END);
    for (let k = 1; k <= steps; k++) {
      const s = END + ((l - 2 * END) * k) / steps;
      if (free(s) === was) {
        s0 = s;
        continue;
      }
      let lo = s0,
        hi = s;
      while (hi - lo > 1e-4) {
        const m = (lo + hi) / 2;
        if (free(m) === was) lo = m;
        else hi = m;
      }
      const q = on(hi),
        d = was ? -1 : 1;
      out.push(
        { a: from, b: q, n, open: was },
        { a: q, b: q, n: [d * t[0], d * t[1]], open: true },
      );
      from = q;
      s0 = s;
      was = !was;
    }
    out.push({ a: from, b, n, open: was });
  });
  return out;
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
