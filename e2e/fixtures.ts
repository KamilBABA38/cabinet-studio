import { expect, test as base, type Page } from '@playwright/test';

/** A 1x1 image that stands in for the photo textures, so tests need no internet. */
export const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

/** A grey sky of one point, in the file format of the real one. */
const SKY = Buffer.concat([
  Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 1\n'),
  Buffer.from([128, 128, 128, 128]),
]);

/** Answers every request for a photo texture, the sky or the noise filter without the internet. */
export async function servePhotos(page: Page) {
  await page.route('https://dl.polyhaven.org/**', (route) => {
    const sky = route.request().url().endsWith('.hdr');
    return route.fulfill({
      contentType: sky ? 'application/octet-stream' : 'image/png',
      headers: { 'access-control-allow-origin': '*' },
      body: sky ? SKY : PIXEL,
    });
  });
  // Nothing in the file: the photo is then made without the noise filter.
  await page.route('https://cdn.jsdelivr.net/**', (route) => route.fulfill({ body: '' }));
}

/** Makes every photo very small, so that a computer without a graphics card can finish it. */
export async function smallPhotos(page: Page, view = 'best') {
  await page.addInitScript((view) => {
    const plan = { w: 320, h: 180, least: 4, most: 8, error: 0.05, looks: [], budget: 20 };
    localStorage.setItem('kd.render', JSON.stringify({ q: 'fast', plan, view }));
  }, view);
}

/** Without a graphics card the shader of the older engine alone can take a minute. */
export const PHOTO_TIME = 240_000;

/**
 * Replaces the photo render, which takes minutes without a graphics card, by a striped picture. Call
 * it before the page opens. A render then runs until `finishRender`. The rest of the 3D view is real.
 */
export async function fakeRenders(page: Page) {
  await page.addInitScript(() => {
    let picture: HTMLCanvasElement | undefined;
    let made = 0;
    Object.assign(window, {
      testRender: (
        place: HTMLElement,
        _options: unknown,
        report: (state: string, part: number) => void,
      ) => {
        const canvas = (picture = document.createElement('canvas'));
        [canvas.width, canvas.height] = [1600, 900];
        place.replaceChildren(canvas);
        report('light', 0.5);
        const paint = canvas.getContext('2d');
        const hue = (made += 1) * 80;
        Object.assign(window, {
          testFinish: () => {
            for (let x = 0; paint && x < 1600; x += 100) {
              paint.fillStyle = `hsl(${String(hue)} 40% ${String(40 + x / 40)}%)`;
              paint.fillRect(x, 0, 100, 900);
            }
            report('done', 1);
          },
        });
      },
      testPicture: () => picture?.toDataURL(),
    });
  });
  await page.route('**/view3d*.js', async (route) => {
    const response = await route.fetch();
    let body = await response.text();
    for (const [name, fake] of [
      ['startRender', 'testRender'],
      ['renderImage', 'testPicture'],
    ] as const) {
      const parts = body.split(`${name}:`);
      if (parts.length !== 2) throw new Error(`${name} is not in view3d.js exactly once.`);
      body = parts.join(`${name}:(...a)=>window.${fake}(...a),real${name}:`);
    }
    await route.fulfill({ response, body });
  });
}

export const finishRender = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { testFinish: () => void }).testFinish();
  });

/**
 * Fails any test during which the page logs an error or throws. A test that makes requests fail on
 * purpose names the messages that the browser itself logs for them in `expectedErrors`.
 */
export const test = base.extend<{ expectedErrors: string[]; failOnPageErrors: undefined }>({
  expectedErrors: [[], { option: true }],
  failOnPageErrors: [
    async ({ page, expectedErrors }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error' && !expectedErrors.includes(message.text()))
          errors.push(message.text());
      });
      await use(undefined);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
