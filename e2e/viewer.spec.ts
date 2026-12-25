import type { Page } from '@playwright/test';
import { expect, servePhotos, test } from './fixtures';

const FIRST = Number(process.env.E2E_PORT ?? 4173);
const APP = `http://localhost:${String(FIRST)}`;
const LINKS = `http://localhost:${String(FIRST + 3)}`;
const SETUP = `${LINKS}#test-key-only-for-this-computer`;

interface Shared {
  room: { w: number };
  walls: unknown[];
  items: { id: string; type: string; open?: number }[];
}

/** Opens the app and makes a link for the kitchen in it. */
async function makeLink(app: Page) {
  await servePhotos(app);
  await app.addInitScript(() => {
    if (localStorage.getItem('kd.projects') === null) localStorage.setItem('kd.projects', '{}');
  });
  await app.goto(APP);
  await app.getByRole('tab', { name: 'Presentation' }).click();
  await app.getByRole('button', { name: '3D link' }).click();
  await app.getByLabel('Setup code').fill('hello');
  await app.getByRole('button', { name: 'Save', exact: true }).last().click();
  await expect(app.getByRole('alert')).toContainText('not a setup code');
  await app.getByLabel('Setup code').fill(SETUP);
  await app.getByRole('button', { name: 'Save', exact: true }).last().click();
  await app.getByRole('button', { name: 'Make the link' }).click();
  const link = app.getByLabel('Link for the customer');
  await expect(link).toHaveValue(new RegExp(`^${LINKS}/k/[\\w-]{22}$`));
  return link.inputValue();
}

/** The customer, who has never seen the app. */
async function openLink(page: Page, link: string) {
  await servePhotos(page);
  await page.goto(link);
  await expect(page.locator('#gl canvas')).toBeVisible();
  await expect(page.locator('#wait')).toBeHidden();
}

/** The light of the kitchen is calculated completely. Without a graphics card there is none to wait for. */
const allLight = (page: Page) =>
  expect(page.locator('body')).toHaveAttribute('data-light', /done|off/, { timeout: 20_000 });

const picture = async (page: Page) => (await page.locator('#gl').screenshot()).toString('base64');
/**
 * How much of the picture looks different, from 0 to 1. A computer without a graphics card does not
 * draw the same view with exactly the same colors twice, so what no eye can see does not count:
 * colors that differ by `seen` or less.
 */
const change = (page: Page, a: string, b: string, seen = 4) =>
  page.evaluate(
    async ({ pictures, seen }) => {
      const [p, q] = await Promise.all(
        pictures.map(async (text) => {
          const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
          const image = await createImageBitmap(new Blob([bytes]));
          const g = new OffscreenCanvas(image.width, image.height).getContext('2d');
          g?.drawImage(image, 0, 0);
          return g?.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      if (p?.length !== q?.length || !p || !q) return 1;
      let n = 0;
      for (let k = 0; k < p.length; k += 4)
        if ([0, 1, 2].some((c) => Math.abs((p[k + c] ?? 0) - (q[k + c] ?? 0)) > seen)) n++;
      return n / (p.length / 4);
    },
    { pictures: [a, b], seen },
  );

test('a customer opens the link, walks around and opens cabinets', async ({ page, browser }) => {
  const app = await (await browser.newContext()).newPage();
  const link = await makeLink(app);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  const answer = page.waitForResponse(/\/api\/links\//);
  await openLink(page, link);
  const text = await (await answer).text();
  const kitchen = JSON.parse(text) as Shared;
  expect(kitchen.items).toHaveLength(20);
  // Neither names nor cabinet codes nor prices.
  expect(text).not.toMatch(/Sample kitchen|LSB36|DB18|price|customer|address|note/i);

  // All doors with one button, and back.
  await allLight(page);
  // The countertop gets sharper a moment after the kitchen is there.
  await page.waitForFunction(
    () => (globalThis as unknown as { kitchen: { sharp: boolean } }).kitchen.sharp,
  );
  const closed = await picture(page);
  await page.getByRole('button', { name: 'Open all' }).click();
  await expect(page.getByRole('button', { name: 'Close all' })).toBeVisible();
  expect(await change(page, await picture(page), closed)).toBeGreaterThan(0.01);
  await page.getByRole('button', { name: 'Close all' }).click();
  await allLight(page);
  // The light is calculated again, with other random numbers for the doors.
  const same = (await page.locator('body').getAttribute('data-light')) === 'done' ? 0.002 : 0;
  await expect
    .poll(async () => change(page, await picture(page), closed))
    .toBeLessThanOrEqual(same);

  // Walking with the keys, then looking around.
  await page.getByRole('button', { name: 'Walk inside' }).click();
  const start = await picture(page);
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowUp');
  const ahead = await picture(page);
  expect(await change(page, ahead, start)).toBeGreaterThan(0.01);
  const size = page.viewportSize() ?? { width: 1280, height: 720 };
  await page.mouse.move(size.width / 2, size.height / 2);
  await page.mouse.down();
  await page.mouse.move(size.width / 2 + 200, size.height / 2, { steps: 4 });
  await page.mouse.up();
  expect(await change(page, await picture(page), ahead)).toBeGreaterThan(0.01);
  expect(errors).toEqual([]);
  await app.context().close();
});

test('standing still turns the picture of the customer into a photo until the next touch', async ({
  page,
  browser,
}) => {
  const app = await (await browser.newContext()).newPage();
  const link = await makeLink(app);
  // Everything that the page needs comes with it.
  const outside: string[] = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(LINKS))
      outside.push(request.url());
  });
  await openLink(page, link);
  await allLight(page);
  expect(outside).toEqual([]);

  const body = page.locator('body');
  const photo = page.locator('#gl .photo');
  const lit = (await body.getAttribute('data-light')) === 'done';
  const able = await page.evaluate(async () => {
    const gpu = (navigator as { gpu?: { requestAdapter(): Promise<object | null> } }).gpu;
    const adapter = (await gpu?.requestAdapter()) as { info?: { isFallbackAdapter?: boolean } };
    return Boolean(adapter) && !adapter.info?.isFallbackAdapter;
  });
  await page.getByRole('button', { name: 'Walk inside' }).click();
  // A computer without a graphics card stays with the live picture.
  if (!lit || !able) {
    await page.waitForTimeout(1500);
    await expect(photo).toHaveCount(0);
    await app.context().close();
    return;
  }
  const live = await picture(page);
  await expect(body).toHaveAttribute('data-photo', 'done', { timeout: 25_000 });
  await expect(photo).toBeVisible();
  // It shows the same place, in the same light.
  expect(await change(page, live, await picture(page), 60)).toBeLessThan(0.1);
  await page.keyboard.press('ArrowLeft');
  await expect(photo).toHaveCount(0);
  await app.context().close();
});

test('the link follows the design only when it is updated, and can be turned off', async ({
  page,
  browser,
}) => {
  const app = await (await browser.newContext()).newPage();
  const link = await makeLink(app);
  const count = async () => {
    const id = link.split('/').at(-1) ?? '';
    const answer = await page.request.get(`${LINKS}/api/links/${id}`);
    return answer.ok() ? ((await answer.json()) as Shared).items.length : answer.status();
  };
  await app.getByRole('button', { name: 'Close', exact: true }).click();
  await app.getByRole('navigation').getByRole('button', { name: 'Plan' }).click();
  await app.locator('#svg .it').first().click();
  await app.keyboard.press('Delete');
  await expect(app.locator('#svg .it')).toHaveCount(19);
  expect(await count()).toBe(20);

  await app.getByRole('tab', { name: 'Presentation' }).click();
  await app.getByRole('button', { name: '3D link' }).click();
  await expect(app.getByLabel('Link for the customer')).toHaveValue(link);
  await app.getByRole('button', { name: 'Update the link' }).click();
  await expect.poll(count).toBe(19);

  app.once('dialog', (dialog) => void dialog.accept());
  await app.getByRole('button', { name: 'Turn off the link' }).click();
  await expect(app.getByRole('button', { name: 'Make the link' })).toBeVisible();
  expect(await count()).toBe(404);
  // In a page of its own: the browser reports the missing kitchen as an error, as it should.
  const customer = await app.context().newPage();
  await customer.goto(link);
  await expect(customer.getByText('This link is not active')).toBeVisible();
  await app.context().close();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a tap opens a drawer or a door, and a second one closes it', async ({ page, browser }) => {
    const app = await (await browser.newContext()).newPage();
    const link = await makeLink(app);
    await openLink(page, link);
    // Everything fits on the screen.
    for (const name of ['Overview', 'Walk inside', 'Open all']) {
      const box = await page.getByRole('button', { name }).boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(390);
    }
    await page.getByRole('button', { name: 'Walk inside' }).tap();
    await expect(page.getByRole('button', { name: 'Walk forward' })).toBeVisible();
    const button = page.locator('#doors');
    // Taps from the middle to the sides until something opens.
    for (let k = 0; k < 24 && (await button.textContent()) === 'Open all'; k++)
      await page.touchscreen.tap(195 + ((k * 47) % 330) - 165, 430 + ((k * 31) % 200) - 40);
    await expect(button).toHaveText('Close all');
    await button.tap();
    await expect(button).toHaveText('Open all');
    await app.context().close();
  });
});
