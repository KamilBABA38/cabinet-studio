import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import {
  expect,
  fakeRenders,
  finishRender,
  PHOTO_TIME,
  servePhotos,
  smallPhotos,
  test,
} from './fixtures';

/** The rules the Windows app sends with its page, so a blocked feature fails here first. */
async function contentSecurityPolicy(): Promise<string> {
  const config = JSON.parse(
    await readFile(new URL('../apps/desktop/src-tauri/tauri.conf.json', import.meta.url), 'utf8'),
  ) as { app: { security: { csp: Record<string, string> } } };
  return Object.entries(config.app.security.csp)
    .map(([name, sources]) => `${name} ${sources}`)
    .join('; ');
}

/** Opens the page as the Windows app does: with its rules and the texts of the private files. */
async function openApp(page: Page, files: { prices?: string; projects?: string } = {}) {
  const policy = await contentSecurityPolicy();
  await servePhotos(page);
  await page.route('/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': policy },
    });
  });
  await page.addInitScript((texts) => {
    Object.assign(globalThis, { CABINET_STUDIO_FILES: texts });
  }, files);
  await page.goto('/');
}

const b24Price = (page: Page) =>
  page.evaluate(() => {
    const [catalog] = JSON.parse(localStorage.getItem('kd.catalogs') ?? '[]') as {
      items: { code: string; prices?: { SW?: number } }[];
    }[];
    return catalog?.items.find(({ code }) => code === 'B24')?.prices?.SW;
  });

test('the page works under the rules of the Windows app', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('#svg .it')).toHaveCount(20);
  await page.getByRole('navigation').getByRole('button', { name: '3D' }).click();
  await expect(page.locator('#gl canvas')).toBeVisible();

  // Saved views reach the paper: their pictures are loaded when the print window opens.
  await page.evaluate(() => {
    window.confirm = () => true;
    window.print = () => {
      const picture = document.querySelector<HTMLImageElement>('#print figure img');
      document.body.dataset.printed = String(picture?.complete ? picture.naturalWidth : 0);
    };
  });
  await page.locator('#main').getByRole('button', { name: 'Save this view' }).click();
  await page.getByRole('tab', { name: 'Presentation' }).click();
  await page.getByRole('button', { name: 'Print quote' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', '1600', { timeout: 20_000 });
});

test('a photo is finished under the rules of the Windows app', async ({ page }) => {
  test.setTimeout(PHOTO_TIME * 1.2);
  await smallPhotos(page);
  await openApp(page);
  await page.getByRole('button', { name: 'Render', exact: true }).click();
  await expect(page.locator('#pts')).toContainText('Done', { timeout: PHOTO_TIME });
});

test('a saved render reaches the paper under the rules of the Windows app', async ({ page }) => {
  await fakeRenders(page);
  await openApp(page);
  await page.getByRole('navigation').getByRole('button', { name: '3D' }).click();
  await expect(page.locator('#gl canvas')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Render', exact: true }).click();
  await expect(page.locator('#pt canvas')).toBeVisible();
  await finishRender(page);
  await page.getByRole('button', { name: 'Save to quote' }).click();
  await expect(page.getByRole('button', { name: 'Saved to quote' })).toBeVisible();
  await page.locator('#modal').getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.vp img[src^="data:"]')).toHaveCount(1);
  await page.evaluate(() => {
    window.confirm = () => true;
    window.print = () => {
      const picture = document.querySelector<HTMLImageElement>('#print figure img');
      document.body.dataset.printed = String(picture?.complete ? picture.naturalWidth : 0);
    };
  });
  await page.getByRole('tab', { name: 'Presentation' }).click();
  await page.getByRole('button', { name: 'Print quote' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', '1600');
});

test('the prices are built in, and private files are taken over after the first start', async ({
  page,
}) => {
  await openApp(page);
  // Compares the kind only, so that a failure does not print the price.
  expect(typeof (await b24Price(page))).toBe('number');

  // All prices and projects here are invented.
  const project = await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<string, object>;
    return { ...Object.values(all)[0], id: 'invented', name: 'Invented kitchen' };
  });
  await openApp(page, {
    prices: '\uFEFFB24|100|110|120|130||25\r\n',
    projects: JSON.stringify({ 'kd.projects': JSON.stringify({ invented: project }) }),
  });
  expect(await b24Price(page)).toBe(100);
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(page.locator('#modal')).toContainText('Invented kitchen');
  await expect(page.locator('#modal')).toContainText('Sample kitchen');
});
