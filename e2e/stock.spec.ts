import type { Page } from '@playwright/test';
import { expect, servePhotos, test } from './fixtures';

/** The Windows app that answers for LineCraft: what it says, and what it was asked. */
interface Warehouse {
  state: string;
  rows: [string, number, string, number][];
  asked: string[][];
}

const BACK = Date.UTC(2090, 0, 11, 18) / 1000;

async function openApp(page: Page, state = 'ok'): Promise<Warehouse> {
  const shop: Warehouse = {
    state,
    rows: [
      ['B24 Shaker White', 0, 'incoming', BACK],
      ['B24 Shaker Dove', 40, 'in_stock', 1],
      ['B30 Shaker White', 1, 'in_stock', 1],
      ['B36 Shaker White', 50, 'in_stock', 1],
    ],
    asked: [],
  };
  await page.route('https://stock.localhost/**', async (route) => {
    const codes = route.request().postDataJSON() as string[];
    if (route.request().url().endsWith('/signin')) shop.state = 'ok';
    else shop.asked.push(codes);
    const rows = shop.rows.filter(
      ([name]) => !codes.length || codes.some((code) => name.startsWith(code + ' ')),
    );
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: shop.state === 'ok' ? { state: 'ok', rows } : { state: shop.state },
    });
  });
  await servePhotos(page);
  await page.addInitScript(() => {
    Object.assign(globalThis, { CABINET_STUDIO_FILES: {} });
    if (localStorage.getItem('kd.projects') === null) localStorage.setItem('kd.projects', '{}');
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'New blank project' }).click();
  return shop;
}

async function place(page: Page, code: string, x = 0) {
  await page.getByPlaceholder('Search code').fill(code);
  await page.locator(`.card[data-code="${code}"]`).click();
  const box = await page.locator('#svg').boundingBox();
  if (!box) throw new Error('no plan');
  await page.mouse.click(box.x + box.width / 2 + x, box.y + box.height / 2);
}

const toast = (page: Page) => page.locator('#toast.on');
const marks = (page: Page) => page.locator('#svg .sk');

test('an item that is out of stock goes in with a warning', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('#stock')).toContainText('Everything in this design is in stock.');
  await page.getByPlaceholder('Search code').fill('B24');
  await expect(page.locator('.card[data-code="B24"] .out')).toHaveText(
    'Out of stock, back Jan 11, 2090',
  );

  await place(page, 'B24');
  const text = 'B24 in Shaker White is out of stock at LineCraft. Expected back Jan 11, 2090.';
  await expect(toast(page)).toHaveText(text);
  await expect(page.locator('#svg .it')).toHaveCount(1);
  await expect(marks(page)).toHaveCount(1);
  await expect(page.locator('#props .warn', { hasText: 'out of stock' })).toHaveText(text);

  // The same cabinet in a door style that is there.
  await page.getByLabel('Cabinet color').selectOption('SD');
  await expect(marks(page)).toHaveCount(0);
  await expect(page.locator('#props')).not.toContainText('out of stock');
});

test('it counts what the whole design uses, and asks again about a new item', async ({ page }) => {
  const shop = await openApp(page);
  await expect(page.locator('#stock')).toContainText('Checked');
  await place(page, 'B30', -200);
  await expect(page.locator('#svg .it')).toHaveCount(1);
  await expect(marks(page)).toHaveCount(0);
  await place(page, 'B30', 200);
  await expect(toast(page)).toHaveText(
    'LineCraft has only 1 of B30 in Shaker White. This design uses 2.',
  );
  await expect(marks(page)).toHaveCount(2);

  // Somebody else buys the last ones while the owner is drawing.
  shop.rows = [['B36 Shaker White', 0, 'incoming', 0]];
  await place(page, 'B36');
  await expect(toast(page)).toHaveText(
    'B36 in Shaker White is out of stock at LineCraft. No date yet.',
  );
  expect(shop.asked.some((codes) => codes.includes('B36'))).toBe(true);
  await expect(marks(page)).toHaveCount(3);
});

test('the order list shows it, the quote does not', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('#stock')).toContainText('Checked');
  await place(page, 'B24');
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await page.getByRole('navigation').getByRole('button', { name: 'Price list' }).click();
  await expect(page.locator('#main .warn', { hasText: 'out of stock' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Print order list' }).click();
  const row = page.locator('#print tr').filter({ hasText: 'Jan 11, 2090' });
  await expect(row.locator('td')).toHaveText(['B24', 'Shaker White', '1', '0', 'Jan 11, 2090']);

  await page.getByRole('button', { name: 'Print quote / PDF' }).click();
  await expect(page.locator('#print')).toContainText('B24');
  await expect(page.locator('#print')).not.toContainText(/stock|LineCraft/i);
});

test('without a sign-in it asks for one and works as before', async ({ page }) => {
  await openApp(page, 'signin');
  await expect(page.locator('#stock')).toContainText('Sign in to LineCraft once');
  await place(page, 'B24');
  await expect(page.locator('#svg .it')).toHaveCount(1);
  await expect(marks(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Sign in to LineCraft' }).click();
  await expect(marks(page)).toHaveCount(1);
  await expect(page.locator('#stock')).toContainText('B24 in Shaker White is out of stock');
});

test('in a browser, where nobody can ask, nothing is shown', async ({ page }) => {
  await servePhotos(page);
  await page.addInitScript(() => {
    if (localStorage.getItem('kd.projects') === null) localStorage.setItem('kd.projects', '{}');
  });
  await page.goto('/');
  await expect(page.locator('#props')).toContainText('Add automatically');
  await expect(page.locator('#stock')).toHaveCount(0);
});
