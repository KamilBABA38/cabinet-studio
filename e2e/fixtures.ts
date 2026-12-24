import { expect, test as base, type Page } from '@playwright/test';

/** A 1x1 image that stands in for the photo textures, so tests need no internet. */
export const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

/** Answers every request for a photo texture without the internet. */
export function servePhotos(page: Page) {
  return page.route('https://dl.polyhaven.org/**', (route) =>
    route.fulfill({
      contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*' },
      body: PIXEL,
    }),
  );
}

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
