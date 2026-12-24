/* From light to photo: how bright and how warm the picture gets, and the film curve.
   Used by both render engines, so that a kitchen looks the same with each. */

/* Exposes and balances white for the light, not for the picture: light divided by surface colour.
   A dark kitchen stays dark and door colours stay true. `light` and `color` hold `step` numbers per
   point, red, green and blue first; `white` is the number for a white surface. noisy: single points of an unfinished picture, whose
   brightest ones mean nothing. */
export function meter(light, color, key, step = 4, white = 1, noisy = false) {
  const v = [],
    m = [0, 0, 0];
  for (let i = 0; i < light.length; i += step) {
    const a = [color[i] / white, color[i + 1] / white, color[i + 2] / white];
    if (Math.min(...a) < 0.06 || Math.min(...a) > 0.995) continue;
    const q = [light[i] / a[0], light[i + 1] / a[1], light[i + 2] / a[2]],
      l = 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2];
    if (!(l > 1e-5 && l < 1e3)) continue;
    v.push(l);
    for (let k = 0; k < 3; k++) m[k] += q[k] / l;
  }
  if (!v.length) return [1, 1, 1];
  v.sort((x, y) => x - y);
  /* a room that is half in the sun: darker, so that the sunny part keeps its detail */
  const e = Math.min(
      key / v[(v.length * 0.6) | 0],
      noisy ? Infinity : (key * 3.2) / v[(v.length * 0.93) | 0],
    ),
    w = m.map((x) => x / v.length);
  return w.map((x) => e * Math.pow(Math.max(x, 1e-3), key < 0.6 ? -0.55 : -0.8));
}
export const KEY = { day: 0.77, night: 0.58 };
