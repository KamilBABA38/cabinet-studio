import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** A 1x1 image that stands in for the photo textures, so tests need no internet. */
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test.beforeEach(async ({ page }) => {
  await page.route('https://dl.polyhaven.org/**', (route) =>
    route.fulfill({
      contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*' },
      body: PIXEL,
    }),
  );
  // An existing but empty project list keeps the developer's private projects out of the tests.
  await page.addInitScript(() => {
    if (localStorage.getItem('kd.projects') === null) localStorage.setItem('kd.projects', '{}');
  });
  await page.goto('/');
});

function openView(page: Page, name: string) {
  return page.getByRole('navigation').getByRole('button', { name }).click();
}

async function newProject(page: Page) {
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'New blank project' }).click();
}

function planItems(page: Page) {
  return page.locator('#svg .it');
}

/** Picks a card in the library, then clicks the middle of the plan. */
async function placeCabinet(page: Page, code: string) {
  await page.getByPlaceholder('Search code').fill(code);
  await page.locator(`.card[data-code="${code}"]`).click();
  await page.locator('#svg').click();
}

test('the sample kitchen opens without layout problems', async ({ page }) => {
  await expect(page).toHaveTitle('Cabinet Studio');
  await expect(page.getByLabel('Project name')).toHaveValue('Sample kitchen');
  await expect(planItems(page)).toHaveCount(20);
  await expect(page.locator('#svg .bad')).toHaveCount(0);
});

test('a cabinet can be placed, rotated, removed and brought back', async ({ page }) => {
  await newProject(page);
  await placeCabinet(page, 'B24');
  await expect(planItems(page)).toHaveCount(1);
  await expect(page.locator('#props')).toContainText('24" × 34 1/2" × 24"');

  await page.keyboard.press('Delete');
  await expect(planItems(page)).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(planItems(page)).toHaveCount(1);
});

test('loaded prices and markup reach the price list', async ({ page }) => {
  await newProject(page);
  await placeCabinet(page, 'B24');
  await openView(page, 'Catalog');
  await page.getByRole('button', { name: 'Load prices' }).click();
  await page.locator('#imptext').fill('Code\tPrice\nB24\t100.00\nTK8\t10.00');
  await page.locator('[data-imp=style]').selectOption('SW');
  await page.getByRole('button', { name: 'Update prices' }).click();

  await openView(page, 'Price list');
  const total = page.locator('.tot tr.g .num');
  // One B24 plus one 8 ft toe kick.
  await expect(total).toHaveText('$110.00');
  await page.getByLabel('Markup %').fill('20');
  await page.getByLabel('Markup %').press('Enter');
  await expect(total).toHaveText('$132.00');
});

test('a project saved to a file opens in another browser', async ({ page }) => {
  await page.getByLabel('Project name').fill('Smith kitchen');
  await page.getByLabel('Project name').press('Enter');
  await page.getByRole('button', { name: 'Projects' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save this project to a file' }).click();
  const file = await readFile(await (await download).path());

  await page.evaluate(() => {
    localStorage.clear();
  });
  await page.reload();
  await expect(page.getByLabel('Project name')).toHaveValue('Sample kitchen');

  await page.getByRole('button', { name: 'Projects' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open from file' }).click();
  await (
    await chooser
  ).setFiles({ name: 'smith.json', mimeType: 'application/json', buffer: file });
  await expect(page.getByLabel('Project name')).toHaveValue('Smith kitchen');
  await expect(planItems(page)).toHaveCount(20);
});

test('elevations and the 3D view draw the kitchen', async ({ page }) => {
  await openView(page, 'Elevations');
  await expect(page.locator('#svg .it').first()).toBeVisible();

  await openView(page, '3D');
  const canvas = page.locator('#gl canvas');
  await expect(canvas).toBeVisible();
  const overview = await canvas.screenshot();
  await page.getByRole('button', { name: 'Inside' }).click();
  await expect(async () => {
    expect((await canvas.screenshot()).equals(overview)).toBe(false);
  }).toPass();
});
