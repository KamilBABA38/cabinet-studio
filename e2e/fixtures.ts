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
export async function smallPhotos(page: Page) {
  await page.addInitScript(() => {
    const plan = { w: 320, h: 180, least: 4, most: 8, error: 0.05, looks: [], budget: 20 };
    localStorage.setItem('kd.render', JSON.stringify({ q: 'fast', plan }));
  });
}

/** Without a graphics card the shader of the older engine alone can take a minute. */
export const PHOTO_TIME = 150_000;

/** Fails any test during which the page logs an error or throws. */
export const test = base.extend<{ failOnPageErrors: undefined }>({
  failOnPageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await use(undefined);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
