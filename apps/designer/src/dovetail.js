/* The corners of a drawer box. The sides end in tails, wider at the end than at the root, and the
   front and back board reach between them with pins, so that the end grain of the pins shows on the
   side of the drawer. Pure and unit-tested. Outlines are [along the side, height] in inches. */

/* Thickness of the boards of a drawer box */
export const BOARD = 0.625;
const PITCH = 1.05,
  PIN = 0.13,
  FLARE = 0.1;

/* The tails of a side of height h: { r0, r1 } at the root, { e0, e1 } at the end */
export function tails(h) {
  const n = Math.max(1, Math.round(h / PITCH)),
    p = h / n,
    pin = Math.min(PIN, p * 0.18),
    flare = Math.min(FLARE, p * 0.12);
  return Array.from({ length: n }, (_, k) => {
    const [a, b] = [k * p + pin, (k + 1) * p - pin];
    return { r0: a + flare, r1: b - flare, e0: a, e1: b };
  });
}
/* Outline of a side with tails at both ends */
export function side(len, h, t = BOARD) {
  const T = tails(h),
    end = (root, tip) =>
      T.flatMap((q) => [
        [root, q.r0],
        [tip, q.e0],
        [tip, q.e1],
        [root, q.r1],
      ]);
  return [[t, 0], [len - t, 0], ...end(len - t, len), [len - t, h], [t, h], ...end(t, 0).reverse()];
}
/* Outlines of the pins at both ends */
export function pins(len, h, t = BOARD) {
  const T = tails(h);
  return [
    [len - t, len],
    [t, 0],
  ].flatMap(([root, tip]) =>
    Array.from({ length: T.length + 1 }, (_, k) => {
      const [low, high] = [T[k - 1], T[k]];
      return [
        [root, low ? low.r1 : 0],
        [tip, low ? low.e1 : 0],
        [tip, high ? high.e0 : h],
        [root, high ? high.r0 : h],
      ];
    }),
  );
}
/* How far a drawer is out when `out` (numbers of fronts) are pulled out: a lower one further, so that
   each can be looked into */
export function reach(fronts, out, n) {
  const f = fronts[n],
    below = out.filter((k) => {
      const q = fronts[k];
      return (
        q &&
        k !== n &&
        ['drawer', 'pull'].includes(q.k) &&
        q.y < f.y - 1 &&
        q.x < f.x + f.w - 1 &&
        f.x < q.x + q.w - 1
      );
    }).length;
  return Math.max(5, 15 - 4.5 * below);
}
