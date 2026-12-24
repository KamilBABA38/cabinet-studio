import { expect, it } from 'vitest';
import { findWarnings, mergeWarnings } from './clearance.js';
import { K, put, room, left } from './clearance.testkit.js';

/* `pnpm check` runs this after everything else and without measuring coverage, which makes the same
   code about three times slower. */
it('checks a kitchen with 60 items well below 10 ms', () => {
  const items = [];
  for (let n = 0; n < 15; n++) {
    items.push(put('base', 'a' + n, 36 + n * 24, 0), put('wall', 'w' + n, 36 + n * 30, 0));
    items.push(left('base', 'b' + n, 36 + n * 24), put('base', 'i' + n, 60 + n * 24, 54));
  }
  const P = room(items, { room: { w: 600, d: 600, h: 96 } });
  /* the best of many runs: other programs and tests that run at the same time do not count */
  let ms = Infinity;
  for (let n = 0; n < 40; n++) {
    const t = performance.now();
    mergeWarnings(findWarnings(P, K));
    ms = Math.min(ms, performance.now() - t);
  }
  expect(ms).toBeLessThan(10);
});
