/* Lamps, windows and the sun as plain numbers, for both render engines. Inches, y up; `color` is the
   light a surface gives off, red, green and blue. */

const KIND = { lamp: 0, round: 1, sky: 2, soft: 3 },
  /* sRGB text like #ffe6cb to linear numbers */
  linear = (hex) =>
    [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)),
  times = (a, k) => a.map((v) => v * k),
  cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
export const brightness = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/* A flat rectangle of light. n: the way it shines, u: along its width w, both of length 1.
   kind 'sky': a window, it shows the sky behind it; `power` is then only an estimate.
   kind 'soft': light without a visible source. */
export function rect({ kind = 'lamp', pos, n, u, w, h, color, power }) {
  const c = times(linear(color), power);
  return {
    kind: KIND[kind],
    pos,
    n,
    u: times(u, w / 2),
    v: times(cross(n, u), h / 2),
    w,
    h,
    area: w * h,
    color: c,
    power: brightness(c),
  };
}
/* A round lamp that shines down */
export const disc = ({ pos, r, color, power }) => ({
  ...rect({ kind: 'round', pos, n: [0, -1, 0], u: [1, 0, 0], w: 2 * r, h: 2 * r, color, power }),
  area: Math.PI * r * r,
});
/* dir: towards the sun, of length 1 */
export const sunlight = (dir, color, power) => ({ dir, color: times(linear(color), power) });
