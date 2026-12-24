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
