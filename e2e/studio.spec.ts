import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

function catalogItem(page: Page, sku: string) {
  return page.getByRole('complementary', { name: 'Catalog' }).getByRole('button', { name: sku });
}

function planCabinets(page: Page) {
  return page.getByRole('group', { name: 'Plan' }).getByRole('button');
}

async function openDesign(page: Page, content: string | Buffer) {
  await page.locator('input[type=file]').setInputFiles({
    name: 'design.json',
    mimeType: 'application/json',
    buffer: Buffer.from(content),
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('adding cabinets updates the plan and the quote, and undo reverts it', async ({ page }) => {
  await page.getByRole('button', { name: 'Plan' }).click();
  await catalogItem(page, 'SB36').click();
  await catalogItem(page, 'B24').click();
  await catalogItem(page, 'W3030').click();

  await expect(planCabinets(page)).toHaveCount(3);
  await expect(page.getByTestId('subtotal')).toHaveText('$1,220.00');
  await expect(page.getByText('No problems found.')).toBeVisible();

  await page.getByLabel('Door style').selectOption('Shaker');
  // 12.5% is rounded per cabinet: 523.13 + 472.50 + 376.88.
  await expect(page.getByTestId('subtotal')).toHaveText('$1,372.51');

  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(planCabinets(page)).toHaveCount(2);
  await expect(page.getByTestId('subtotal')).toHaveText('$885.00');
});

test('moving a cabinet accepts fractions and reports overlaps', async ({ page }) => {
  await page.getByRole('button', { name: 'Plan' }).click();
  await catalogItem(page, 'B24').click();
  await catalogItem(page, 'SB36').click();

  const offset = page.getByLabel('From left end');
  await expect(offset).toHaveValue('24"');
  await offset.fill('20 1/2');
  await offset.press('Enter');
  await expect(offset).toHaveValue('20 1/2"');
  await expect(page.getByText('B24 overlaps SB36.')).toBeVisible();

  await offset.fill('wide');
  await expect(offset).toHaveAttribute('aria-invalid', 'true');
});

test('a full wall explains why nothing was added', async ({ page }) => {
  for (let count = 0; count < 4; count++) await catalogItem(page, 'SB36').click();
  await expect(page.getByTestId('subtotal')).toHaveText('$1,860.00');
  await catalogItem(page, 'B15').click();
  await expect(page.getByRole('status')).toContainText('B15 does not fit');
  await expect(page.getByTestId('subtotal')).toHaveText('$1,860.00');
});

test('a saved design opens again after a reload', async ({ page }) => {
  await page.getByLabel('Add to wall').selectOption('West');
  await catalogItem(page, 'P1884').click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save' }).click();
  const saved = await readFile(await (await download).path());

  await page.reload();
  await page.getByRole('button', { name: 'Plan' }).click();
  await expect(planCabinets(page)).toHaveCount(0);
  await openDesign(page, saved);
  await expect(planCabinets(page)).toHaveAccessibleName('P1884, West');
});

test('a file that is not a design is refused and the current work is kept', async ({ page }) => {
  await catalogItem(page, 'B24').click();
  await openDesign(page, '{"not":"a design"}');
  await expect(page.getByRole('status')).toContainText('not a design');
  await expect(page.getByTestId('subtotal')).toHaveText('$420.00');
});

test('the 3D view draws the cabinets', async ({ page }) => {
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  // Two equal frames in a row mean the empty room has finished rendering.
  let emptyRoom = await canvas.screenshot();
  await expect(async () => {
    const next = await canvas.screenshot();
    const isStable = next.equals(emptyRoom);
    emptyRoom = next;
    expect(isStable).toBe(true);
  }).toPass();

  await catalogItem(page, 'B24').click();
  await expect(async () => {
    expect((await canvas.screenshot()).equals(emptyRoom)).toBe(false);
  }).toPass();
});

test('the interface is available in Turkish', async ({ page }) => {
  await page.getByLabel('Language').selectOption('Türkçe');
  await expect(page.getByRole('heading', { name: 'Katalog' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
});
