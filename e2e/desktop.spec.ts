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
import { APP_SERVICE, MARKS, choosePlan, scannedPdf, sendAnswer } from './plan';
import { readPresentation } from './pptx';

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
  // What stock.rs says before the owner has signed in to LineCraft.
  await page.route('https://stock.localhost/ask', (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: { state: 'signin' },
    }),
  );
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
  await expect(page.locator('#stock')).toContainText('Sign in to LineCraft once');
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

test('a PowerPoint presentation is saved under the rules of the Windows app', async ({ page }) => {
  await openApp(page);
  await page.locator('[data-act="style"][data-k="counter"][data-v="marble"]').click();
  await page.getByRole('navigation').getByRole('button', { name: 'Price list' }).click();
  await page.getByRole('button', { name: 'PowerPoint' }).click();
  const download = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Save PowerPoint' }).click();
  const { slides, xml } = await readPresentation(await download);
  expect(slides.map(({ title }) => title).slice(0, 2)).toEqual(['Sample kitchen', 'Floor plan']);
  // Without a saved picture the first slide gets one from 3D, which was never opened here.
  expect(slides[0]?.pictures['Sample kitchen']?.length).toBeGreaterThan(5000);
  expect(slides.at(-1)?.texts).toContain('Marble');
  expect(xml).not.toContain('$');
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

test('a scanned plan is opened, read and built under the rules of the app', async ({ page }) => {
  await page.route(APP_SERVICE, (route) => sendAnswer(route, MARKS));
  await openApp(page);
  await page.getByRole('button', { name: 'New from a plan' }).click();
  await choosePlan(page, {
    name: 'scan.pdf',
    mimeType: 'application/pdf',
    buffer: scannedPdf(),
  });
  const scan = page.getByAltText('Page 1');
  await expect(scan).toBeVisible();
  const shade = await scan.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d');
    context?.drawImage(img, 0, 0, 1, 1);
    return context?.getImageData(0, 0, 1, 1).data[0];
  });
  expect(shade).toBeLessThan(10);

  await page.getByRole('button', { name: 'Read the plan' }).click();
  await expect(page.getByRole('heading', { name: 'Check what was read' })).toBeVisible();
});
