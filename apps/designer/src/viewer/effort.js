/* How much work the device of a customer gets. Pure and unit-tested. */

/* How fine the light is: `fine` dots per inch in a light map of `size`, `turns` times two rays for each.
   A phone has a small screen and a slow graphics card. null: this device has none, and would need
   minutes. */
export function howFine(card, touch) {
  if (!card || /swiftshader|llvmpipe|software|basic render/i.test(card)) return null;
  return touch
    ? { size: [1024, 1024], fine: 0.7, turns: 64 }
    : { size: [1024, 2048], fine: 1, turns: 128 };
}
/* The size and effort of a photo. w, h: the picture on the page in CSS pixels, dpr: screen pixels in
   one of them, touch: a phone or tablet, which should not get hot */
export function effort(w, h, dpr, touch) {
  const most = touch ? 0.8e6 : 2.1e6,
    k = Math.min(dpr, Math.sqrt(most / (w * h)));
  return {
    w: Math.max(16, Math.round(w * k)),
    h: Math.max(16, Math.round(h * k)),
    least: 24,
    most: 64,
    error: 0.03,
    looks: [8],
    budget: touch ? 10 : 18,
  };
}
