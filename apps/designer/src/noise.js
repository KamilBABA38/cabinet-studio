/* Smooth noise that repeats, for the drawn textures. Pure: the same numbers in every browser. */

/* Tileable noise, about -1..1. per: cells per repeat, sd: which pattern */
export function noise(per, sd) {
  let q = sd * 7919 + 13;
  const r = () => (q = (q * 16807) % 2147483647) / 2147483647,
    /* one more row and column than there are cells: the first ones again */
    n = per + 1,
    gx = new Float64Array(n * n),
    gy = new Float64Array(n * n);
  for (let j = 0; j < per; j++)
    for (let i = 0; i < per; i++) {
      const a = r() * 6.2832,
        k = j * n + i;
      gx[k] = Math.cos(a);
      gy[k] = Math.sin(a);
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = (j % per) * n + (i % per);
      gx[j * n + i] = gx[k];
      gy[j * n + i] = gy[k];
    }
  return (x, y) => {
    x *= per;
    y *= per;
    const i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j,
      k = (((j % per) + per) % per) * n + (((i % per) + per) % per),
      l = k + n,
      s = u * u * u * (u * (u * 6 - 15) + 10),
      t = v * v * v * (v * (v * 6 - 15) + 10),
      a = gx[k] * u + gy[k] * v,
      b = gx[k + 1] * (u - 1) + gy[k + 1] * v,
      c = gx[l] * u + gy[l] * (v - 1),
      d = gx[l + 1] * (u - 1) + gy[l + 1] * (v - 1);
    return 1.5 * (a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t);
  };
}
/* The same with finer and finer detail. o: how many times */
export function fbm(p, o, sd) {
  const N = Array.from({ length: o }, (_, i) => noise(p << i, sd + i * 31));
  return (x, y) => {
    let v = 0,
      a = 0.55;
    for (let i = 0; i < o; i++) {
      v += a * N[i](x, y);
      a *= 0.5;
    }
    return v;
  };
}
