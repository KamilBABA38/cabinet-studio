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

/** Clicks a point given in inches on the plan. */
async function clickPlan(page: Page, x: number, y: number) {
  const [sx, sy] = await page.locator('#svg').evaluate(
    (svg: SVGSVGElement, [px, py]) => {
      const point = new DOMPoint(px, py).matrixTransform(svg.getScreenCTM() ?? undefined);
      return [point.x, point.y] as const;
    },
    [x, y] as const,
  );
  await page.mouse.move(sx - 4, sy);
  await page.mouse.move(sx, sy);
  await page.mouse.click(sx, sy);
}

async function drawAngledRoom(page: Page) {
  await newProject(page);
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.getByRole('button', { name: 'Draw room' }).click();
  for (const [x, y] of [
    [0, 0],
    [150, 0],
    [150, 70],
    [95, 125],
    [0, 125],
    [0, 0],
  ] as const) {
    await clickPlan(page, x, y);
  }
}

test('a room with an angled wall can be drawn and furnished', async ({ page }) => {
  await drawAngledRoom(page);
  await expect(page.locator('#props')).toContainText('Walls');
  await expect(page.locator('.vx')).toHaveCount(5);

  // A window with exact sizes on the angled wall.
  await page.locator('[data-ui="win.w"]').fill('30');
  await page.locator('[data-ui="win.w"]').press('Enter');
  await page.getByRole('button', { name: 'Add window' }).click();
  await clickPlan(page, 121, 96);
  await page.getByLabel('To left corner').fill('12');
  await page.getByLabel('To left corner').press('Enter');
  await expect(page.getByLabel('To left corner')).toHaveValue('12"');
  await expect(page.locator('#props').getByLabel('Width')).toHaveValue('30"');

  await page.getByPlaceholder('Search code').fill('B24');
  await page.locator('.card[data-code="B24"]').click();
  await clickPlan(page, 110, 90);
  await expect(page.getByLabel('Turned')).toHaveValue('135°');
  await expect(page.locator('#svg .bad')).toHaveCount(0);

  await openView(page, 'Elevations');
  await page.getByRole('button', { name: 'Wall 3' }).click();
  await expect(page.locator('#svg .it')).toHaveCount(2);
  await openView(page, '3D');
  await expect(page.locator('#gl canvas')).toBeVisible();
});

test('a wall takes an exact length and typed lengths draw walls', async ({ page }) => {
  await newProject(page);
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await clickPlan(page, 72, -2.5);
  await page.locator('[data-wset=len]').fill("13'");
  await page.locator('[data-wset=len]').press('Enter');
  await expect(page.locator('[data-wset=len]')).toHaveValue('156"');

  await page.getByRole('button', { name: 'Draw inner wall' }).click();
  await clickPlan(page, 60, 60);
  await page.keyboard.type('30');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('.vx')).toHaveCount(6);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.vx')).toHaveCount(4);
});

test('a countertop made from a photo survives a reload and a saved file', async ({ page }) => {
  await newProject(page);
  await placeCabinet(page, 'SB36');
  await page.getByRole('tab', { name: 'Surfaces' }).click();
  await page.getByLabel('Front overhang').fill('12');
  await page.getByLabel('Front overhang').press('Enter');
  await page.getByRole('button', { name: 'From photo' }).first().click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose a photo' }).click();
  await (await chooser).setFiles({ name: 'my stone.png', mimeType: 'image/png', buffer: PIXEL });
  await page.getByRole('button', { name: 'Use in this kitchen' }).click();
  const material = page.locator('select[data-set="style.counter"]');
  await expect(material.locator('option:checked')).toHaveText('my stone');

  await page.reload();
  await page.getByRole('tab', { name: 'Surfaces' }).click();
  await expect(material.locator('option:checked')).toHaveText('my stone');
  await openView(page, 'Price list');
  await expect(page.locator('#main')).toContainText('my stone, 9.0 sq ft');

  await page.getByRole('tab', { name: 'Home' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save file' }).click();
  const file = JSON.parse(await readFile(await (await download).path(), 'utf8')) as {
    materials: { name: string }[];
  };
  expect(file.materials.map((m) => m.name)).toEqual(['my stone']);
});

test('a project saved by an older version still opens', async ({ page }) => {
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
      string,
      Record<string, unknown> & { opts: Record<string, unknown> }
    >;
    for (const project of Object.values(all)) {
      project.v = 4;
      delete project.walls;
      delete project.notes;
      delete project.opts.ctO;
      delete project.opts.ctT;
    }
    localStorage.setItem('kd.projects', JSON.stringify(all));
  });
  await page.reload();
  await expect(planItems(page)).toHaveCount(20);
  await expect(page.locator('#svg .bad')).toHaveCount(0);
  await openView(page, 'Price list');
  await expect(page.locator('#main')).toContainText('sq ft');
});

test('dark mode is remembered', async ({ page }) => {
  await page.getByRole('button', { name: 'Dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  // Paper stays white.
  const panel = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--paper'));
  expect(await panel()).toBe('#12110e');
  await page.emulateMedia({ media: 'print' });
  expect(await panel()).toBe('#fff');
  await page.emulateMedia({ media: 'screen' });

  await page.getByRole('button', { name: 'Light mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('a photo render starts in an angled room', async ({ page }) => {
  // Without the downloads the render still has to work, with plain light and no noise filter.
  await page.route('https://dl.polyhaven.org/**/*.hdr', (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      body: Buffer.concat([
        Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 1\n'),
        Buffer.from([128, 128, 128, 128]),
      ]),
    }),
  );
  await page.route('https://cdn.jsdelivr.net/**', (route) => route.fulfill({ body: '' }));
  await drawAngledRoom(page);
  await placeCabinet(page, 'B24');
  await page.getByRole('button', { name: 'Add window' }).click();
  await clickPlan(page, 40, 1);
  await page.getByRole('button', { name: 'Render' }).click();
  // Shown once the whole scene is built. Preparing the graphics card after that can take a minute.
  await expect(page.locator('#pts')).toContainText(/Setting up the lights|Calculating light/, {
    timeout: 15_000,
  });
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
