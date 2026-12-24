/* Measures the page of a customer and saves pictures of it. Not part of the app or of the checks.

   pnpm exec vite build --mode viewer && node links/serve.mjs 4872
   node bench/link.mjs --url http://localhost:4872 --out some/folder
     [--scene drawn] [--views over,walk,sink,island] [--phone] [--slow 4] [--open] [--rest]

   --phone: the screen of a phone. --slow: a processor that many times slower. --open: all doors open.
   --rest: also waits for the photo of a customer who stands still.
   seen: ms until the kitchen is visible, light: until all its light is there, KB: loaded without cache,
   frame: ms per frame while the camera turns, photo: ms until it appears and until it is finished. */
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { shareable } from '../src/links/share.js';

const { values: o } = parseArgs({
    options: {
      url: { type: 'string', default: 'http://localhost:4872' },
      out: { type: 'string', default: 'bench-out' },
      scene: { type: 'string', default: 'drawn' },
      views: { type: 'string', default: 'over,walk,sink,island' },
      phone: { type: 'boolean', default: false },
      slow: { type: 'string', default: '1' },
      open: { type: 'boolean', default: false },
      rest: { type: 'boolean', default: false },
    },
  }),
  /* places in the scene `drawn` */
  VIEWS = {
    walk: { pos: [150, 62, 150], target: [60, 44, 30], fov: 62 },
    sink: { pos: [110, 58, 70], target: [66, 42, 10], fov: 62 },
    island: { pos: [60, 60, 55], target: [130, 36, 110], fov: 62 },
    stove: { pos: [75, 58, 75], target: [10, 44, 62], fov: 62 },
  };

const scenes = JSON.parse(await readFile(new URL('scenes.json', import.meta.url), 'utf8')),
  answer = await fetch(`${o.url}/api/links`, {
    method: 'POST',
    /* the key of links/serve.mjs */
    headers: {
      authorization: 'Bearer test-key-only-for-this-computer',
      'content-type': 'application/json',
    },
    body: JSON.stringify(shareable(scenes[o.scene], [], () => [])),
  }),
  { id } = await answer.json();
await mkdir(o.out, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-gpu'] }),
  page = await browser.newPage(
    o.phone
      ? {
          viewport: { width: 390, height: 844 },
          deviceScaleFactor: 3,
          isMobile: true,
          hasTouch: true,
        }
      : { viewport: { width: 1600, height: 900 } },
  );
page.on('pageerror', (e) => console.log('page error:', e.message));
const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.enable');
let bytes = 0;
cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
if (o.slow !== '1') await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(o.slow) });

const now = () => page.evaluate(() => Math.round(performance.now()));
await page.goto(`${o.url}/k/${id}`);
await page.waitForFunction(() => document.querySelector('#wait').hidden, null, { timeout: 60000 });
const seen = await now(),
  light = () =>
    page
      .waitForFunction(() => /done|off/.test(document.body.dataset.light), null, { timeout: 60000 })
      .then(now, () => null);
console.log(JSON.stringify({ seen, light: await light(), KB: Math.round(bytes / 1024) }));
if (o.open) {
  await page.click('#doors');
  await page.waitForTimeout(200);
  await light();
}
for (const v of o.views.split(',')) {
  if (v === 'over') await page.click('#over');
  else await page.evaluate((v) => globalThis.kitchen.setView(v), VIEWS[v]);
  await page.waitForTimeout(100);
  /* reading one dot makes the graphics card finish the picture */
  const frame = await page.evaluate(() => {
    const V = globalThis.kitchen,
      was = V.getView(),
      gl = document.querySelector('#gl canvas').getContext('webgl2'),
      dot = new Uint8Array(4),
      times = [];
    for (let k = 0; k < 60; k++) {
      const t = performance.now(),
        [x, y, z] = was.target;
      V.setView({ ...was, target: [x + Math.sin(k / 9) * 6, y, z] });
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
      times.push(performance.now() - t);
    }
    V.setView(was);
    times.sort((a, b) => a - b);
    return [times[30], times[54]].map((v) => Math.round(v * 10) / 10);
  });
  const from = await now(),
    save = (name) => page.locator('#gl').screenshot({ path: join(o.out, `${name}.png`) });
  await save(v);
  const row = { view: v, frame: frame[0], 'slowest tenth': frame[1] };
  if (o.rest && v !== 'over') {
    const until = (what) =>
      page
        .waitForFunction((w) => w.includes(document.body.dataset.photo), what, { timeout: 30000 })
        .then(now)
        .then((t) => t - from);
    try {
      row.photo = [await until(['on', 'done']), await until(['done'])];
      await page.waitForTimeout(800);
      await save(`${v}-rest`);
    } catch {
      row.photo = null;
    }
  }
  console.log(JSON.stringify(row));
}
await browser.close();
