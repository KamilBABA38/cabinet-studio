import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import {
  expect,
  fakeRenders,
  finishRender,
  PHOTO_TIME,
  PIXEL,
  servePhotos,
  smallPhotos,
  test,
} from './fixtures';
import { MARKS, NOTE, SERVICE, choosePlan, linesPdf, planPdf, sendAnswer } from './plan';
import { readPresentation } from './pptx';

test.beforeEach(async ({ page }) => {
  await servePhotos(page);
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

/** Takes the partner prices out of the catalog, so that only prices set in the test are in a total. */
async function removeCabinetPrices(page: Page) {
  await page.evaluate(() => {
    const catalogs = JSON.parse(localStorage.getItem('kd.catalogs') ?? '[]') as {
      items: { price: number | null; prices?: object }[];
    }[];
    for (const item of catalogs.flatMap(({ items }) => items)) {
      item.price = null;
      delete item.prices;
    }
    localStorage.setItem('kd.catalogs', JSON.stringify(catalogs));
  });
  await page.reload();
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
  await expect(page.locator('#svg .cw')).toHaveCount(0);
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

/** Picks a card in the library, then clicks a point given in inches on the plan. */
async function placeAt(page: Page, code: string, x: number, y: number) {
  await page.getByPlaceholder('Search code').fill(code);
  await page.locator(`.card[data-code="${code}"]`).click();
  await clickPlan(page, x, y);
}

/** Drags from one point of the plan to another, both in inches. */
async function dragPlan(
  page: Page,
  from: [number, number],
  to: [number, number],
  button: 'left' | 'right' = 'left',
) {
  const [a, b] = await page.locator('#svg').evaluate(
    (svg: SVGSVGElement, points) =>
      points.map(([x, y]) => {
        const point = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM() ?? undefined);
        return [point.x, point.y] as const;
      }),
    [from, to],
  );
  await page.mouse.move(...(a as [number, number]));
  await page.mouse.down({ button });
  await page.mouse.move(...(b as [number, number]), { steps: 4 });
  await page.mouse.up({ button });
}

/** Picks the L, U or box and types its size. The next click on the plan places it. */
async function pickShape(page: Page, name: string, width?: string, depth?: string) {
  await page.getByRole('button', { name, exact: true }).click();
  const size = page.locator('#draw');
  if (width) await size.getByLabel('Width').fill(width);
  if (depth) await size.getByLabel('Depth').fill(depth);
}

/** The room and the added walls of the open project. */
async function roomOf(page: Page) {
  return page.evaluate(() => {
    const id = JSON.parse(localStorage.getItem('kd.last') ?? 'null') as string;
    const projects = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
      string,
      {
        room: { w: number; d: number; pts?: { x: number; y: number; open?: boolean }[] };
        walls: { ax: number; ay: number; bx: number; by: number }[];
        items: unknown[];
      }
    >;
    const project = projects[id];
    if (!project) throw new Error('No open project');
    return { room: project.room, walls: project.walls, items: project.items.length };
  });
}

async function drawAngledRoom(page: Page) {
  await newProject(page);
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await pickShape(page, 'Box', '150', '125');
  await clickPlan(page, 72, 60);
  // One more corner in the right wall, then the front right corner moves in.
  await clickPlan(page, 152, 40);
  await page.getByRole('button', { name: 'Add a corner' }).click();
  await dragPlan(page, [150, 62.5], [150, 70]);
  await dragPlan(page, [150, 125], [95, 125]);
  await page.keyboard.press('Escape');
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
  await page.getByLabel('Left to wall').fill('12');
  await page.getByLabel('Left to wall').press('Enter');
  await expect(page.getByLabel('Left to wall')).toHaveValue('12"');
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

  await page.getByRole('button', { name: 'Straight wall' }).click();
  await clickPlan(page, 60, 60);
  await page.keyboard.type('30');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('.vx')).toHaveCount(6);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.vx')).toHaveCount(4);
});

test('walls drawn next to each other are connected and have a floor and elevations', async ({
  page,
}) => {
  await newProject(page);
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.locator('#svg').hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  const draw = async (...points: [number, number][]) => {
    await page.getByRole('button', { name: 'Straight wall' }).click();
    for (const [x, y] of points) await clickPlan(page, x, y);
    await page.getByRole('button', { name: 'Finish' }).click();
  };
  await draw([200, 100], [200, 0]);
  await draw([202, 2], [330, 0]);
  // Four room corners and three wall ends: two of the four share one place.
  const ends = await page
    .locator('.vx')
    .evaluateAll((all) => all.map((c) => [c.getAttribute('cx'), c.getAttribute('cy')].join()));
  expect(ends).toHaveLength(8);
  expect(new Set(ends).size).toBe(7);

  await placeAt(page, 'B24', 260, 12);
  await expect(page.locator('#svg .bad')).toHaveCount(0);
  await openView(page, 'Elevations');
  await page.getByRole('button', { name: 'Wall B', exact: true }).click();
  await expect(page.locator('#svg .it')).toHaveCount(1);
  await page.getByRole('button', { name: 'Wall A', exact: true }).click();
  await expect(page.locator('#svg .it')).toHaveCount(0);
});

test('a second room is added and the first one keeps its cabinets', async ({ page }) => {
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.locator('#svg').hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  const before = await page.locator('#svg .it').count();
  await pickShape(page, 'L shape');
  // Turned once, the L has a back and a right wall.
  await page.keyboard.press('r');
  await dragPlan(page, [240, 0], [340, 90]);
  await expect(page.locator('#svg .it')).toHaveCount(before);
  await expect(page.locator('#svg .bad')).toHaveCount(0);
  await openView(page, 'Elevations');
  await expect(page.locator('.wl button')).toContainText([
    'Back',
    'Right',
    'Front',
    'Left',
    'Wall A',
    'Wall B',
  ]);
  const { room, walls } = await roomOf(page);
  expect(room.pts).toBeUndefined();
  // The floor between the walls is 100 by 90 inches, and the walls meet in the middle of both.
  expect(walls).toMatchObject([
    { ax: 240, ay: -2.25, bx: 342.25, by: -2.25 },
    { ax: 342.25, ay: -2.25, bx: 342.25, by: 90 },
  ]);
  await openView(page, 'Plan');
  await page.keyboard.press('Control+z');
  await expect(page.locator('.vx')).toHaveCount(4);
  await expect(page.locator('#svg .it')).toHaveCount(before);
});

for (const [name, corners, names] of [
  ['L shape', 'L', ['Wall 1', 'Wall 2']],
  ['U shape', 'U', ['Wall 1', 'Wall 2', 'Wall 3']],
  ['Box', 'box', ['Back', 'Right', 'Front', 'Left']],
] as const) {
  test(`the ${corners} becomes the room of a new project`, async ({ page }) => {
    await newProject(page);
    await page.getByRole('tab', { name: 'Room layout' }).click();
    await pickShape(page, name, `12'6"`, '100 1/2');
    await expect(page.locator('.sh path')).toHaveCount(names.length);
    await clickPlan(page, 60, 60);
    await expect(page.locator('#draw')).toBeHidden();
    await expect(page.locator('.vx')).toHaveCount(4);
    const { room, walls } = await roomOf(page);
    expect([room.w, room.d]).toEqual([150, 100.5]);
    expect((room.pts ?? []).filter((q) => q.open)).toHaveLength(4 - names.length);
    expect(walls).toHaveLength(0);

    // Every wall takes an exact length.
    await clickPlan(page, 75, -2.5);
    await page.locator('[data-wset=len]').fill("13'");
    await page.locator('[data-wset=len]').press('Enter');
    expect((await roomOf(page)).room.w).toBe(156);

    await placeAt(page, 'B24', 60, 14);
    await expect(page.locator('#svg .bad')).toHaveCount(0);
    await openView(page, 'Elevations');
    await expect(page.locator('.wl button')).toHaveText([...names]);
    await expect(page.locator('#svg .it')).toHaveCount(1);
    await openView(page, '3D');
    await expect(page.locator('#gl canvas')).toBeVisible();

    // Cabinet, length and the whole shape: three steps.
    await openView(page, 'Plan');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z');
    const old = await roomOf(page);
    expect([old.room.w, old.room.d, old.room.pts]).toEqual([144, 120, undefined]);
  });
}

test('a shape is dragged from corner to corner, turned with R and stopped with Escape', async ({
  page,
}) => {
  await newProject(page);
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await pickShape(page, 'U shape');
  await page.keyboard.press('Escape');
  await expect(page.locator('#draw')).toBeHidden();
  await expect(page.locator('.sh')).toHaveCount(0);

  // Two turns: the U opens to the back. The drag goes from the front right corner.
  await pickShape(page, 'U shape');
  await page.keyboard.press('r');
  await page.getByRole('button', { name: 'Turn (R)' }).click();
  await dragPlan(page, [130, 100], [20, 10]);
  const { room } = await roomOf(page);
  expect([room.w, room.d]).toEqual([110, 90]);
  expect(room.pts?.map((q) => !!q.open)).toEqual([true, false, false, false]);

  // A number goes into the width, R turns while typing too, and Enter takes the size, then places.
  await page.getByRole('button', { name: 'L shape', exact: true }).click();
  await page.keyboard.type('48');
  await page.keyboard.press('r');
  await page.keyboard.press('Enter');
  await expect(page.locator('#draw').getByLabel('Width')).toHaveValue('48"');
  await page.keyboard.press('Enter');
  await expect(page.locator('#draw')).toBeHidden();
  const added = (await roomOf(page)).walls;
  expect(added).toHaveLength(2);
  expect((added[0]?.bx ?? 0) - (added[0]?.ax ?? 0)).toBe(50.25);
  // Turned once: the second wall goes down from the right end of the first.
  expect(added[1]?.ax).toBe(added[0]?.bx);
  await page.keyboard.press('Control+z');

  // The next shape is added, also while there are no cabinets yet.
  await page.locator('#svg').hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  await pickShape(page, 'Box', '60', '48');
  await clickPlan(page, 200, 60);
  const after = await roomOf(page);
  expect(after.room).toEqual(room);
  expect(after.walls).toHaveLength(4);
  await page.keyboard.press('Control+z');
  expect((await roomOf(page)).walls).toHaveLength(0);
});

test('a U beside the kitchen snaps to its wall, and its walls stay connected', async ({ page }) => {
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.locator('#svg').hover();
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 200);
  const before = await roomOf(page),
    { w, d } = before.room;
  await pickShape(page, 'U shape');
  await page.keyboard.press('r');
  await dragPlan(page, [w + 7, 3], [w + 100, d - 3]);
  const { room, walls, items } = await roomOf(page);
  expect(room).toEqual(before.room);
  expect(items).toBe(before.items);
  await expect(page.locator('#svg .bad')).toHaveCount(0);
  // The walls begin at the outside of the kitchen wall, in line with its back and front wall.
  expect(walls).toHaveLength(3);
  expect(Math.min(...walls.flatMap((q) => [q.ax, q.bx]))).toBe(w + 4.5);
  expect(walls.map((q) => q.ay)).toEqual([-2.25, -2.25, d + 2.25]);

  // Pulling a corner makes the room bigger, and its walls stay square and connected.
  const x = walls[1]?.ax ?? 0,
    y = walls[1]?.ay ?? 0;
  await dragPlan(page, [x, y], [x + 20, y]);
  const pulled = (await roomOf(page)).walls;
  expect([pulled[0]?.bx, pulled[1]?.ax, pulled[2]?.ax]).toEqual([x + 20, x + 20, x + 20]);

  await placeAt(page, 'B24', w + 50, 14);
  await expect(page.locator('#svg .bad')).toHaveCount(0);
});

test('a room drawn with the older tools opens as it was', async ({ page }) => {
  const pts = [
    { x: 0, y: 0 },
    { x: 150, y: 0 },
    { x: 150, y: 70 },
    { x: 95, y: 125, open: true },
    { x: 0, y: 125 },
  ];
  await page.evaluate((outline) => {
    const all = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
      string,
      { room: Record<string, unknown>; items: unknown[] }
    >;
    for (const project of Object.values(all)) {
      Object.assign(project.room, { w: 150, d: 125, pts: outline });
      project.items = [];
    }
    localStorage.setItem('kd.projects', JSON.stringify(all));
  }, pts);
  await page.reload();
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await expect(page.locator('.vx')).toHaveCount(5);
  expect((await roomOf(page)).room.pts).toEqual(pts);
  await page.getByRole('button', { name: 'Back to a rectangle' }).click();
  await expect(page.locator('.vx')).toHaveCount(4);
  const { room } = await roomOf(page);
  expect([room.w, room.d, room.pts]).toEqual([150, 125, undefined]);
});

test('a room can have only one or two walls', async ({ page }) => {
  await newProject(page);
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await pickShape(page, 'L shape', '140', '90');
  await clickPlan(page, 72, 60);
  await openView(page, 'Elevations');
  await expect(page.locator('.wl button')).toHaveText(['Wall 1', 'Wall 2']);
  await openView(page, 'Plan');
  await clickPlan(page, -2.5, 45);
  await page.getByLabel('No wall here, open side').check();
  await openView(page, 'Elevations');
  await expect(page.locator('.wl button')).toHaveText(['Wall 1']);
  await openView(page, 'Plan');
  // Going on from the open end makes the new wall part of the room.
  await page.getByRole('button', { name: 'Straight wall' }).click();
  await clickPlan(page, 140, 0);
  await clickPlan(page, 140, 90);
  await page.getByRole('button', { name: 'Finish' }).click();
  await openView(page, 'Elevations');
  await expect(page.locator('.wl button')).toHaveText(['Wall 1', 'Wall 2']);
});

/** Where the items of the open project are, by code. */
async function places(page: Page) {
  return page.evaluate(() => {
    const projects = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
      string,
      { items: { code: string; x: number; y: number; rot: number }[] }
    >;
    return Object.values(projects)
      .flatMap((p) => p.items)
      .map(({ code, x, y, rot }) => ({ code, x, y, rot }));
  });
}

test('several cabinets are selected and moved by a typed distance in one step', async ({
  page,
}) => {
  const props = page.locator('#props'),
    selected = page.locator('#svg .it.sel'),
    before = await places(page),
    /* the sample kitchen's island: two drawer bases */
    moved = (dx: number, dy: number) =>
      before.map((i) => (i.code === 'DB30-3' ? { ...i, x: i.x + dx, y: i.y + dy } : i));

  await clickPlan(page, 75, 90);
  await expect(selected).toHaveCount(1);
  await page.keyboard.down('Shift');
  await clickPlan(page, 105, 90);
  await clickPlan(page, 45, 18);
  await expect(props).toContainText('3 items selected');
  await clickPlan(page, 45, 18);
  await page.keyboard.up('Shift');
  await expect(props).toContainText('2 items selected');

  await page.getByLabel('Distance to move').fill(`1'2 1/2"`);
  await page.getByRole('button', { name: 'Right →' }).click();
  expect(await places(page)).toEqual(moved(14.5, 0));
  await expect(selected).toHaveCount(2);
  await page.keyboard.press('Control+z');
  expect(await places(page)).toEqual(before);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();

  // Dragging one of them next to the left wall moves both and turns neither.
  await dragPlan(page, [75, 90], [35, 100]);
  const after = await places(page),
    [a, b] = after.filter((i) => i.code === 'DB30-3');
  expect(a?.x).toBeLessThan(45);
  expect(after).toEqual(moved((a?.x ?? 0) - 75, (a?.y ?? 0) - 86));
  expect((b?.x ?? 0) - (a?.x ?? 0)).toBe(30);
  await page.keyboard.press('Control+z');

  // A plain click selects one again, and Delete removes a whole group.
  await clickPlan(page, 105, 90);
  await expect(selected).toHaveCount(1);
  await page.getByRole('button', { name: 'Select touching cabinets' }).click();
  await expect(selected).toHaveCount(2);
  await page.keyboard.press('Delete');
  await expect(planItems(page)).toHaveCount(18);
});

test('a box or Ctrl+A selects many items, and windows stay in their wall', async ({ page }) => {
  const props = page.locator('#props'),
    selected = page.locator('#svg .it.sel'),
    before = await places(page);
  await page.keyboard.down('Shift');
  await dragPlan(page, [50, 65], [120, 110]);
  await page.keyboard.up('Shift');
  await expect(selected).toHaveCount(2);
  await page.keyboard.press('Control+d');
  await expect(planItems(page)).toHaveCount(22);
  await expect(selected).toHaveCount(2);
  await expect(page.locator('#svg .bad')).toHaveCount(0);
  await page.keyboard.press('Control+z');

  await page.keyboard.press('Control+a');
  await expect(selected).toHaveCount(20);
  await expect(props).toContainText('stay where they are in the wall');
  await page.keyboard.press('Shift+ArrowDown');
  expect(await places(page)).toEqual(
    before.map((i) => (/^(WIN|DOOR)/.test(i.code) ? i : { ...i, y: i.y + 1 })),
  );
  await page.keyboard.press('Escape');
  await expect(selected).toHaveCount(0);

  // The right button moves the view, and what is selected stays selected.
  const box = await page.locator('#svg').getAttribute('viewBox');
  await dragPlan(page, [60, 130], [70, 120], 'right');
  await expect(selected).toHaveCount(0);
  expect(await page.locator('#svg').getAttribute('viewBox')).not.toBe(box);
});

test('a drag over the floor selects everything it touches, without moving the view', async ({
  page,
}) => {
  const svg = page.locator('#svg');
  const chosen = page.locator('#svg .it.sel');
  const view = await svg.getAttribute('viewBox');
  for (const tab of ['Home', 'Room layout', 'Items']) {
    await page.getByRole('tab', { name: tab }).click();
    // Over both cabinets of the island.
    await dragPlan(page, [50, 65], [130, 110]);
    await expect(chosen, tab).toHaveCount(2);
    await expect(page.locator('#props')).toContainText('2 items selected');
    // A second box starts again. A click on the floor ends the selection.
    await dragPlan(page, [50, 65], [70, 110]);
    await expect(chosen, tab).toHaveCount(1);
    await clickPlan(page, 60, 130);
    await expect(chosen, tab).toHaveCount(0);
  }
  await expect(svg).toHaveAttribute('viewBox', view ?? '');

  // The right button moves the view and keeps the selection; a right-click on the floor ends it.
  await dragPlan(page, [50, 65], [70, 110]);
  await dragPlan(page, [60, 130], [70, 120], 'right');
  await expect(svg).not.toHaveAttribute('viewBox', view ?? '');
  await expect(chosen).toHaveCount(1);
  await dragPlan(page, [60, 130], [60, 130], 'right');
  await expect(chosen).toHaveCount(0);
});

test('a selected item shows its gaps to the walls, and typing one moves it', async ({ page }) => {
  const props = page.locator('#props');
  const gap = (name: string) => props.getByLabel(name, { exact: true });
  const lines = page.locator('#svg .gaps');
  // The island looks at the back wall, so the left wall of the room is on its right.
  await clickPlan(page, 75, 92);
  await expect(gap('Right to wall')).toHaveValue('60"');
  await expect(gap('Left to wall')).toHaveValue('66"');
  await expect(gap('Back to wall')).toHaveValue('52"');
  await expect(gap('Front to wall')).toHaveValue('74"');
  for (const size of ['60"', '66"', '52"', '74"']) await expect(lines).toContainText(size);

  // A window: along its wall, and up to the ceiling.
  await page.keyboard.press('Escape');
  await expect(lines).toHaveCount(0);
  await clickPlan(page, -2, 78);
  await expect(gap('Left to wall')).toHaveValue('58"');
  await expect(gap('Right to wall')).toHaveValue('64"');
  await expect(gap('Back to wall')).toHaveCount(0);
  await gap('Right to wall').fill('60');
  await gap('Right to wall').press('Enter');
  await expect(gap('Left to wall')).toHaveValue('62"');
  await gap('Top to ceiling').fill('12');
  await gap('Top to ceiling').press('Enter');
  await expect(gap('From floor')).toHaveValue('48"');
  await page.getByRole('button', { name: 'Center between walls' }).click();
  await expect(gap('Left to wall')).toHaveValue('61"');
  await expect(gap('Right to wall')).toHaveValue('61"');

  // More than there is does nothing.
  await gap('Left to wall').fill('200');
  await gap('Left to wall').press('Enter');
  await expect(page.locator('#toast')).toContainText('There is only 122"');
  await expect(gap('Left to wall')).toHaveValue('61"');

  // The same lines in Elevations.
  await openView(page, 'Elevations');
  await page.getByRole('button', { name: 'Left', exact: true }).click();
  await expect(lines).toContainText('61"');
  await expect(lines).toContainText('48"');
  await expect(lines).toContainText('12"');
});

test('a countertop is resized by dragging and by typing', async ({ page }) => {
  await page.getByRole('tab', { name: 'Surfaces' }).click();
  await clickPlan(page, 80, 88);
  const props = page.locator('#props');
  await expect(props.getByLabel('Length')).toHaveValue('60"');
  await dragPlan(page, [90, 98], [90, 110]);
  await expect(props.getByLabel('Extra at the back')).toHaveValue('12"');
  await expect(props.getByLabel('Depth')).toHaveValue('37 1/2"');
  await props.getByLabel('Length').fill('80');
  await props.getByLabel('Length').press('Enter');
  await expect(props.getByLabel('Length')).toHaveValue('80"');
  await page.keyboard.press('Control+z');
  await expect(props.getByLabel('Length')).toHaveValue('60"');
  await page.getByRole('button', { name: 'Make it a free piece' }).click();
  await expect(page.locator('#svg .it.top')).toHaveCount(1);
});

interface Stand {
  code: string;
  type: string;
  w: number;
  x: number;
  y: number;
  rot?: number;
  h?: number;
  src?: string;
  name?: string;
}

/** Opens a kitchen with a drawn wall at the back and one on the right, and these things in it. */
async function drawnKitchen(page: Page, things: Stand[]) {
  await newProject(page);
  await page.evaluate((list) => {
    const id = JSON.parse(localStorage.getItem('kd.last') ?? '""') as string,
      all = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
        string,
        { room: object; walls: object[]; items: object[]; price: object }
      >,
      project = all[id];
    if (!project) throw new Error('No open project');
    const corners = [
      [0, 0],
      [200, 0],
      [200, 150],
      [0, 150],
    ].map(([x, y]) => ({ x, y, open: true }));
    project.room = { w: 200, d: 150, h: 96, top: 84, pts: corners, free: true };
    project.walls = [
      { id: 'back', ax: 0, ay: 0, bx: 200, by: 0, t: 4.5, h: null },
      { id: 'side', ax: 200, ay: 0, bx: 200, by: 150, t: 4.5, h: null },
    ];
    project.items = list.map((thing, k) => ({
      id: `t${String(k)}`,
      src: 'cab',
      name: thing.code,
      h: 34.5,
      d: 24,
      z: 0,
      rot: 0,
      hinge: 'L',
      price: null,
      note: '',
      ...thing,
    }));
    localStorage.setItem('kd.projects', JSON.stringify(all));
  }, things);
  await page.reload();
  await page.getByRole('tab', { name: 'Surfaces' }).click();
}

async function withCtrl(page: Page, x: number, y: number) {
  await page.keyboard.down('Control');
  await clickPlan(page, x, y);
  await page.keyboard.up('Control');
}

test('two countertops with a gap become one, follow their cabinets and come apart again', async ({
  page,
}) => {
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await drawnKitchen(page, [
    { code: 'B24', type: 'base', w: 24, x: 42, y: 14.25 },
    { code: 'SB36', type: 'sink', w: 36, x: 72, y: 14.25 },
    { code: 'B18', type: 'base', w: 18, x: 123, y: 14.25 },
  ]);
  const sizes = page.locator('#svg .cts'),
    props = page.locator('#props');
  await expect(sizes).toHaveText(['60" × 25 1/2"', '18" × 25 1/2"']);
  await clickPlan(page, 42, 20);
  await withCtrl(page, 123, 20);
  await props.getByRole('button', { name: 'Connect countertops' }).click();
  // 30" to 132", with the 24" between them.
  await expect(sizes).toHaveText(['102" × 25 1/2"']);
  await expect(props).toContainText('18.1 sq ft');

  // One line in the list and in the price, the same square feet in both.
  await openView(page, 'Price list');
  await expect(page.locator('#main .sheet').first()).toContainText('18.1 sq ft');
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await page.getByRole('button', { name: 'Print countertop list' }).click();
  const rows = page.locator('#print tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('102" × 25 1/2"');
  await expect(rows.first()).toContainText('36" sink base');
  await openView(page, 'Plan');

  // A cabinet that moves takes the countertop along, and a new edge goes all around.
  await page.keyboard.press('Escape');
  await clickPlan(page, 123, 20);
  await props.getByLabel('Countertop edge').selectOption('ogee');
  const edges = async () => (await saved(page))?.items.map(({ edge }) => edge);
  expect(await edges()).toEqual(['ogee', 'ogee', 'ogee']);
  await page.getByRole('tab', { name: 'Home' }).click();
  await clickPlan(page, 123, 20);
  await props.getByLabel('Right to wall').fill('53.75');
  await props.getByLabel('Right to wall').press('Enter');
  await expect(props).toContainText('114" × 25 1/2"');
  await page.keyboard.press('Control+z');
  await expect(props).toContainText('102" × 25 1/2"');

  await props.getByRole('button', { name: 'Disconnect countertops' }).click();
  await page.keyboard.press('Escape');
  await expect(sizes).toHaveText(['60" × 25 1/2"', '18" × 25 1/2"']);
  await page.keyboard.press('Control+z');
  await expect(sizes).toHaveText(['102" × 25 1/2"']);
});

test('a countertop has one line around it and none between its cabinets', async ({ page }) => {
  await drawnKitchen(page, [
    { code: 'B24', type: 'base', w: 24, x: 42, y: 14.25 },
    { code: 'SB36', type: 'sink', w: 36, x: 72, y: 14.25 },
    { code: 'B18', type: 'base', w: 18, x: 130, y: 14.25 },
  ]);
  const rims = page.locator('#svg .rim'),
    width = (k: number) =>
      rims.nth(k).evaluate((path) => (path as unknown as SVGPathElement).getBBox().width);
  await expect(rims).toHaveCount(2);
  expect(await width(0)).toBeCloseTo(60, 1);
  expect(await width(1)).toBeCloseTo(18, 1);
  for (const tab of ['Surfaces', 'Home']) {
    await page.getByRole('tab', { name: tab }).click();
    await expect(page.locator('#svg .ctp').first()).toHaveCSS('stroke', 'none');
  }
  // The sides of the cabinets show through on all tabs but Surfaces.
  const side = page.locator('#svg .it .b').first();
  await expect(side).not.toHaveCSS('stroke', 'none');
  await page.getByRole('tab', { name: 'Surfaces' }).click();
  await expect(side).toHaveCSS('stroke', 'none');
});

test('a click on the front of a countertop picks it, not the toe kick below it', async ({
  page,
}) => {
  await drawnKitchen(page, [
    { code: 'B24', type: 'base', w: 24, x: 42, y: 14.25 },
    { code: 'B18', type: 'base', w: 18, x: 90, y: 14.25 },
  ]);
  const props = page.locator('#props');
  // The toe kick is 3" behind the fronts, and a wider strip around it takes clicks.
  await clickPlan(page, 42, 22.2);
  await expect(props.getByLabel('Countertop edge')).toBeVisible();
  await withCtrl(page, 90, 22.2);
  await props.getByRole('button', { name: 'Connect countertops' }).click();
  await expect(page.locator('#svg .cts')).toHaveText(['69" × 25 1/2"']);

  // On the other tabs the toe kick can be selected.
  await page.getByRole('tab', { name: 'Home' }).click();
  await page.keyboard.press('Escape');
  await clickPlan(page, 42, 22.2);
  await expect(props.locator('h3').first()).toContainText('TK8');
});

test('countertops in a corner and of an island are connected, or it says why not', async ({
  page,
}) => {
  await drawnKitchen(page, [
    { code: 'B24', type: 'base', w: 24, x: 42, y: 14.25 },
    {
      code: 'RANGE30',
      type: 'range',
      src: 'app',
      name: 'Range 30"',
      w: 30,
      h: 36,
      x: 70,
      y: 14.25,
    },
    { code: 'B36', type: 'base', w: 36, x: 110, y: 14.25 },
    { code: 'B24', type: 'base', w: 24, x: 185.75, y: 52, rot: 90 },
    { code: 'B30', type: 'base', w: 30, x: 50, y: 92, rot: 180 },
    { code: 'B30', type: 'base', w: 30, x: 90, y: 92, rot: 180 },
  ]);
  const sizes = page.locator('#svg .cts'),
    connect = page.locator('#ribbon').getByRole('button', { name: 'Connect countertops' }),
    toast = page.locator('#toast');
  await connect.click();
  await expect(toast).toContainText('hold Ctrl');
  await clickPlan(page, 42, 20);
  await withCtrl(page, 110, 20);
  await connect.click();
  await expect(toast).toHaveText('The Range 30" stands between them.');
  await expect(sizes).toHaveCount(5);

  // The corner of the room is filled: the outline has six sides.
  await clickPlan(page, 110, 20);
  await withCtrl(page, 185, 60);
  await connect.click();
  await expect(toast).toHaveText('The countertops are one piece now.');
  const around = page.locator('#svg .around');
  await expect(around).toHaveCount(1);
  expect((await around.getAttribute('d'))?.match(/[\d.]+[ ,][\d.]+/g)).toHaveLength(6);

  await clickPlan(page, 50, 98);
  await withCtrl(page, 90, 98);
  await connect.click();
  await page.keyboard.press('Escape');
  await expect(sizes.filter({ hasText: '70" × 25 1/2"' })).toHaveCount(1);
  await expect(sizes.filter({ hasText: '105 3/4" × 61 3/4"' })).toHaveCount(1);
  await expect(sizes).toHaveCount(3);

  // It is still so after opening the project again, and 3D shows it.
  await page.reload();
  await expect(around).toHaveCount(2);
  await openView(page, '3D');
  await expect(page.locator('#gl canvas')).toBeVisible();
});

const RIBBON = ['Home', 'Room layout', 'Items', 'Surfaces', 'Annotations', 'Presentation'];

test('countertop sizes are on the plan on every tab and cover no other text', async ({ page }) => {
  const sizes = page.locator('#svg .cts');
  const expected = [
    '18" × 25 1/2"',
    '36" × 25 1/2"',
    '36" × 36"',
    '60" × 25 1/2"',
    '75" × 25 1/2"',
  ];
  for (const theme of ['Dark mode', 'Light mode']) {
    await page.getByRole('button', { name: theme }).click();
    for (const tab of RIBBON) {
      await page.getByRole('tab', { name: tab }).click();
      expect((await sizes.allTextContents()).sort(), tab).toEqual(expected);
      const covered = await page.locator('#svg').evaluate((svg) => {
        // The letters themselves: a line of text has empty space above and below them.
        const boxes = [...svg.querySelectorAll('text')].map((e) => {
          const { left, right, top, bottom } = e.getBoundingClientRect();
          const m = e.getScreenCTM();
          const upright = !m || Math.abs(m.b) < Math.abs(m.a);
          const x = upright ? 0 : (right - left) * 0.24;
          const y = upright ? (bottom - top) * 0.24 : 0;
          return {
            text: e.textContent,
            size: !!e.closest('.cts'),
            box: { left: left + x, right: right - x, top: top + y, bottom: bottom - y },
          };
        });
        return boxes
          .filter((a) => a.size)
          .flatMap((a) =>
            boxes
              .filter(
                (b) =>
                  a !== b &&
                  a.box.left < b.box.right &&
                  b.box.left < a.box.right &&
                  a.box.top < b.box.bottom &&
                  b.box.top < a.box.bottom,
              )
              .map((b) => `${a.text} over ${b.text}`),
          );
      });
      expect(covered, tab).toEqual([]);
    }
  }

  // The countertop itself is drawn on every tab too, for the same 9 cabinets.
  for (const tab of RIBBON) {
    await page.getByRole('tab', { name: tab }).click();
    await expect(page.locator('#svg .ctp'), tab).toHaveCount(9);
  }

  // A size never catches a click: the cabinet under it is selected and dragged as before.
  await page.getByRole('tab', { name: 'Home' }).click();
  const island = await sizes.filter({ hasText: '60"' }).boundingBox();
  const [x, y] = [(island?.x ?? 0) + 8, (island?.y ?? 0) + (island?.height ?? 0) / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 60, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#svg .it.sel')).toHaveCount(1);
  await expect(sizes.filter({ hasText: '60"' })).toHaveCount(0);
  await expect(sizes.filter({ hasText: '30" × 25 1/2"' })).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await expect(sizes.filter({ hasText: '60"' })).toHaveCount(1);

  // The size follows the countertop, also a free piece. A selected one shows its large sizes.
  await page.getByRole('tab', { name: 'Surfaces' }).click();
  await clickPlan(page, 80, 88);
  await expect(sizes).toHaveCount(4);
  await page.locator('#props').getByLabel('Length').fill('72');
  await page.locator('#props').getByLabel('Length').press('Enter');
  await page.getByRole('button', { name: 'Make it a free piece' }).click();
  await page.keyboard.press('Escape');
  await expect(sizes.filter({ hasText: '72" × 25 1/2"' })).toHaveCount(1);

  // The quote stays as it was.
  await page.evaluate(() => {
    window.print = () => undefined;
    window.confirm = () => true;
  });
  await page.getByRole('button', { name: 'Projects' }).focus();
  await page.getByRole('tab', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Print or PDF' }).click();
  await expect(page.locator('#print svg').first()).toBeAttached();
  await expect(page.locator('#print .cts')).toHaveCount(0);
  // The printed plan shows where the countertops are. The free piece is not one of these.
  expect(await page.locator('#print .ctp').count()).toBeGreaterThan(0);
});

/** Presses the mouse wheel like a button, `times` times in one place. */
/** As quick as a hand: a slow computer that is still drawing must not come between the presses. */
async function pressWheel(page: Page, times: number) {
  const presses: Promise<void>[] = [];
  for (let n = 0; n < times; n++)
    presses.push(page.mouse.down({ button: 'middle' }), page.mouse.up({ button: 'middle' }));
  await Promise.all(presses);
}

test('pressing the mouse wheel twice fits the plan, and dragging it moves the view', async ({
  page,
}) => {
  const svg = page.locator('#svg');
  const seen = () => svg.getAttribute('viewBox');
  const fitted = await seen();
  // Tells whether the browser may start its own scroll mode.
  await page.evaluate(() => {
    window.addEventListener('mousedown', (e) => {
      document.body.dataset.stopped = String(e.defaultPrevented);
    });
  });
  const box = await svg.boundingBox();
  const [x, y] = [(box?.x ?? 0) + 200, (box?.y ?? 0) + 200];
  const zoom = async () => {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, -300);
    await expect.poll(seen).not.toBe(fitted);
  };

  await zoom();
  await pressWheel(page, 2);
  await expect.poll(seen).toBe(fitted);
  await expect(page.locator('body')).toHaveAttribute('data-stopped', 'true');

  // The same as the button.
  await zoom();
  await page.getByRole('button', { name: 'Fit plan' }).click();
  await expect.poll(seen).toBe(fitted);
  await expect(page.getByRole('button', { name: 'Fit plan' })).toHaveAttribute('title', /wheel/);

  // One press does nothing; a drag moves the view, also when it follows a press.
  await zoom();
  const zoomed = await seen();
  await pressWheel(page, 1);
  await page.waitForTimeout(700);
  expect(await seen()).toBe(zoomed);
  await pressWheel(page, 1);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(x + 80, y + 40, { steps: 4 });
  await page.mouse.up({ button: 'middle' });
  const moved = await seen();
  expect(moved).not.toBe(zoomed);
  expect(moved).not.toBe(fitted);
  expect(moved?.split(' ').slice(2)).toEqual(zoomed?.split(' ').slice(2));

  // The left button does not fit the view.
  await page.mouse.dblclick(x, y);
  expect(await seen()).toBe(moved);
});

test('backsplash tile is measured on the walls and priced by the square foot', async ({ page }) => {
  // A project from before tile had a price.
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
      string,
      { price: { splash?: number } }
    >;
    for (const project of Object.values(all)) delete project.price.splash;
    localStorage.setItem('kd.projects', JSON.stringify(all));
  });
  await removeCabinetPrices(page);
  await openView(page, 'Price list');
  const total = page.locator('#main .tot tr.g .num'),
    tile = page.locator('.sheet').first().getByRole('row').filter({ hasText: 'TILE' });
  await expect(total).toHaveText('$0.00');
  // By hand: 54" and 36" of counter x 18", 30" x 30" behind the range, and on the window wall
  // 77" x 18" and 34" x 6.8" below the window: 4137.2 square inches.
  await expect(tile).toContainText('Subway tile backsplash, 28.7 sq ft');
  await expect(page.getByLabel('Backsplash tile $/sq ft')).toHaveValue('0');

  for (const [label, value] of [
    ['Backsplash tile $/sq ft', '10'],
    ['Counter $/sq ft', '50'],
    ['Tax %', '10'],
  ] as const) {
    await page.getByLabel(label).fill(value);
    await page.getByLabel(label).press('Enter');
  }
  await expect(tile).toContainText('$287.31');
  // 2,085.16 for the countertop and 287.31 for the tile, plus tax.
  await expect(total).toHaveText('$2,609.71');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download for Excel' }).click();
  const csv = await readFile(await (await download).path(), 'utf8');
  expect(csv).toMatch(/TILE,"?Subway tile backsplash, 28\.7 sq ft"?,.*287\.31/);

  await page.evaluate(() => {
    window.print = () => undefined;
  });
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Print quote / PDF' }).click();
  await expect(page.locator('#print')).toContainText('Subway tile backsplash, 28.7 sq ft');
  await expect(page.locator('#print')).toContainText('$2,609.71');

  await page.getByLabel('Backsplash', { exact: true }).selectOption('none');
  await expect(tile).toHaveCount(0);
  await expect(total).toHaveText('$2,293.67');
});

test('the whole room can be mirrored, and back', async ({ page }) => {
  const design = () =>
    page.evaluate(() => {
      interface Item {
        code: string;
        x: number;
        y: number;
        hinge: string;
      }
      interface Saved {
        room: { w: number };
        items: Item[];
        updated: number;
      }
      const all = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<string, Saved>;
      const p = Object.values(all).sort((a, b) => b.updated - a.updated)[0];
      return { w: p?.room.w ?? 0, items: p?.items ?? [] };
    });
  const sizes = () => page.locator('#svg text').allTextContents();
  await placeCabinet(page, 'B24');
  const before = await design(),
    warned = await page.locator('#issues .warn, #main .warn').count(),
    drawn = (await sizes()).sort();
  expect(before.items.length).toBeGreaterThan(10);
  await page.getByRole('button', { name: 'Mirror room' }).click();
  const after = await design();
  expect(after.items.map((i) => [i.code, Math.round(after.w - i.x), Math.round(i.y)])).toEqual(
    before.items.map((i) => [i.code, Math.round(i.x), Math.round(i.y)]),
  );
  expect(await page.locator('#issues .warn, #main .warn').count()).toBe(warned);
  expect((await sizes()).sort()).toEqual(drawn);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect((await design()).items).toEqual(before.items);
});

test('a door size typed while a cabinet is being placed starts a door', async ({ page }) => {
  await newProject(page);
  await page.getByPlaceholder('Search code').fill('B24');
  await page.locator('.card[data-code="B24"]').click();
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.getByPlaceholder('Search code').fill('B24');
  await page.locator('.card[data-code="B24"]').click();
  const width = page.locator('#ribbon input[data-ui="door.w"]');
  await width.fill('30');
  await width.press('Enter');
  await expect(page.locator('#hint')).toContainText('DOOR30: click where you want it');
});

test('a discount lowers the total before tax and is on the quote', async ({ page }) => {
  await removeCabinetPrices(page);
  await openView(page, 'Price list');
  const total = page.locator('#main .tot tr.g .num').first();
  await expect(page.getByLabel('Discount %')).toHaveValue('0');
  await expect(page.locator('#main .tot').first()).not.toContainText('Discount');
  for (const [label, value] of [
    ['Counter $/sq ft', '50'],
    ['Tax %', '10'],
    ['Delivery $', '100'],
  ] as const) {
    await page.getByLabel(label).fill(value);
    await page.getByLabel(label).press('Enter');
  }
  // 2,085.16 for the countertop, 208.52 tax, 100 delivery.
  await expect(total).toHaveText('$2,393.67');
  await page.getByLabel('Discount %').fill('20');
  await page.getByLabel('Discount %').press('Enter');
  await expect(page.locator('#main .tot').first()).toContainText('Discount 20%');
  await expect(page.locator('#main .tot').first()).toContainText('−$417.03');
  await expect(page.locator('#main .tot').first()).toContainText('Tax 10%');
  // 1,668.13 plus 166.81 tax, plus delivery without a discount.
  await expect(total).toHaveText('$1,934.94');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download for Excel' }).click();
  expect(await readFile(await (await download).path(), 'utf8')).toMatch(/Discount 20%.*-417\.03/);

  await page.evaluate(() => {
    window.print = () => undefined;
  });
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Print quote / PDF' }).click();
  await expect(page.locator('#print')).toContainText('Discount 20%');
  await expect(page.locator('#print')).toContainText('$1,934.94');
});

test('typing goes on in the next field, and one click is enough after typing', async ({ page }) => {
  await openView(page, 'Price list');
  // With the mouse and the keyboard of a person: fill() and click() would find the new field again.
  const press = async (field: Locator) => {
    await field.scrollIntoViewIfNeeded();
    const box = await field.boundingBox();
    if (!box) throw new Error('The field is not on the page.');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  const customer = page.locator('[data-set="customer"]');
  const address = page.locator('[data-set="address"]');
  const tax = page.getByLabel('Tax %');
  await press(customer);
  await page.keyboard.type('Ann');
  await page.keyboard.press('Tab');
  await page.keyboard.type('12 Road');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.type('Ben');
  await press(address);
  await page.keyboard.press('End');
  await page.keyboard.type(' West');
  await press(tax);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('7');
  await expect(customer).toHaveValue('Ben');
  await expect(address).toHaveValue('12 Road West');

  const assembled = page.locator('[data-set="opts.asm"]');
  await expect(assembled).not.toBeChecked();
  await press(assembled);
  await expect(assembled).toBeChecked();
  await expect(tax).toHaveValue('7');
  await press(tax);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('8');
  await press(page.getByRole('navigation').getByRole('button', { name: 'Plan' }));
  await expect(page.locator('#svg')).toBeVisible();
  await openView(page, 'Price list');
  await expect(tax).toHaveValue('8');
});

test('a room door opens to the chosen side, in or out, or slides', async ({ page }) => {
  // The sample kitchen has one door, in the lower wall.
  const arc = page.locator('#svg path.hg[data-door]');
  const place = async () => {
    const door = await arc.boundingBox();
    if (!door) throw new Error('No door on the plan.');
    return { x: door.x + door.width / 2, y: door.y + door.height / 2 };
  };
  const before = await arc.getAttribute('d'),
    inside = await place();
  await page
    .locator('#svg .it', { has: page.locator('path[data-door]') })
    .locator('rect.b')
    .click();
  const side = page.getByLabel('Hinge side');
  await expect(side).toHaveValue('L');
  await side.selectOption('R');
  await expect(arc).not.toHaveAttribute('d', before ?? '');
  await page.getByLabel('Opens').selectOption('out');
  await expect.poll(async () => (await place()).y).toBeGreaterThan(inside.y + 20);
  await page.getByLabel('Opens').selectOption('slide');
  await expect(arc).toHaveCount(0);
  await expect(side).toHaveCount(0);
  await page.reload();
  await expect(planItems(page).first()).toBeVisible();
  await expect(arc).toHaveCount(0);
});

test('the countertop list has every piece and no prices', async ({ page }) => {
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await openView(page, 'Price list');
  await page.getByLabel('Counter $/sq ft').fill('50');
  await page.getByLabel('Counter $/sq ft').press('Enter');
  await page.getByRole('button', { name: 'Print countertop list' }).click();
  const paper = page.locator('#print'),
    rows = paper.locator('tbody tr');
  await expect(rows.first()).toContainText('36" × 36" corner');
  await expect(rows.filter({ hasText: '60" × 25 1/2"' })).toContainText('13, 14');
  await expect(rows.filter({ hasText: '75" × 25 1/2"' })).toContainText('36" sink base');
  await expect(paper).not.toContainText('$');
  // The pieces add up to what the price list charges for.
  const feet = (await rows.locator('td:last-child').allTextContents()).map(Number);
  const total = feet.pop() ?? 0;
  expect(Math.abs(feet.reduce((a, b) => a + b, 0) - total)).toBeLessThan(0.3);
  await expect(page.locator('#main .sheet').first()).toContainText(`${total.toFixed(1)} sq ft`);
});

test('own costs are on the quote, with or without tax', async ({ page }) => {
  await removeCabinetPrices(page);
  await openView(page, 'Price list');
  const totals = page.locator('#main .tot').first(),
    rows = page.locator('#main .cost');
  for (const [label, value] of [
    ['Counter $/sq ft', '50'],
    ['Tax %', '10'],
    ['Discount %', '20'],
  ] as const) {
    await page.getByLabel(label).fill(value);
    await page.getByLabel(label).press('Enter');
  }
  await expect(totals.locator('tr.g .num')).toHaveText('$1,834.94');
  await page.getByRole('button', { name: 'Add a cost' }).click();
  await expect(rows.first().getByLabel('Name of the cost')).toBeFocused();
  await rows.first().getByLabel('Name of the cost').fill('Remove the <b>old</b> kitchen');
  await rows.first().getByLabel('Name of the cost').press('Enter');
  await rows.first().getByLabel('Amount in dollars').fill('$1,000');
  await rows.first().getByLabel('Amount in dollars').press('Enter');
  await expect(totals.locator('tr.g .num')).toHaveText('$2,834.94');
  await expect(totals).toContainText('Remove the <b>old</b> kitchen');
  await rows.first().getByLabel('Taxed').check();
  await expect(totals.locator('tr.g .num')).toHaveText('$2,934.94');
  await page.getByRole('button', { name: 'Add a cost' }).click();
  await rows.nth(1).getByLabel('Amount in dollars').fill('-34.94');
  await rows.nth(1).getByLabel('Amount in dollars').press('Enter');
  await expect(totals.locator('tr.g .num')).toHaveText('$2,900.00');

  await page.reload();
  await openView(page, 'Price list');
  await expect(totals.locator('tr.g .num')).toHaveText('$2,900.00');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download for Excel' }).click();
  const csv = await readFile(await (await download).path(), 'utf8');
  expect(csv).toMatch(/old<\/b> kitchen.*1000\.00/);
  expect(csv).toMatch(/Other.*-34\.94/);
  await rows.first().getByRole('button', { name: 'Remove this cost' }).click();
  await rows.first().getByRole('button', { name: 'Remove this cost' }).click();
  await expect(rows).toHaveCount(0);
  await expect(totals.locator('tr.g .num')).toHaveText('$1,834.94');
});

test('the quote has the logo and the text of the company', async ({ page }) => {
  await page.evaluate(() => {
    window.print = () => undefined;
    window.confirm = () => true;
  });
  await openView(page, 'Price list');
  const print = async () => {
    await page.getByRole('button', { name: 'Print quote / PDF' }).click();
    await expect(page.locator('#print')).toContainText('Item list');
  };
  await print();
  await expect(page.locator('#print .hd img')).toHaveCount(0);
  await expect(page.locator('#print .terms')).toHaveCount(0);

  const logo = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [1200, 300];
    canvas.getContext('2d')?.fillRect(100, 100, 900, 100);
    return canvas.toDataURL().split(',')[1] ?? '';
  });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose a logo' }).click();
  await (
    await chooser
  ).setFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(logo, 'base64'),
  });
  await expect(page.locator('#main .logo img')).toBeVisible();
  await page
    .getByLabel('Text on the quote')
    .fill('Half now, half on delivery.\n<b>Valid 30 days</b>');
  await page.getByLabel('Text on the quote').blur();

  await page.reload();
  await page.evaluate(() => {
    window.print = () => undefined;
    window.confirm = () => true;
  });
  await openView(page, 'Price list');
  await print();
  const size = await page
    .locator('#print .hd img')
    .evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]);
  expect(size).toEqual([600, 150]);
  await expect(page.locator('#print .terms')).toHaveText(
    'Half now, half on delivery.\n<b>Valid 30 days</b>',
  );
  await page.emulateMedia({ media: 'print' });
  const box = await page.locator('#print .hd img').boundingBox();
  expect(box?.height).toBeLessThanOrEqual(80);
  expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(4, 1);
  await page.emulateMedia({ media: 'screen' });

  await page.getByRole('button', { name: 'Remove logo' }).click();
  await print();
  await expect(page.locator('#print .hd img')).toHaveCount(0);
});

test('all projects go into one file and come back in another browser', async ({
  page,
  browser,
}) => {
  await openView(page, 'Price list');
  const company = page.locator('[data-sset="company"]');
  await company.fill('Test Kitchens');
  await company.blur();
  await openView(page, 'Plan');
  await page.getByLabel('Project name').fill('First kitchen');
  await page.getByLabel('Project name').press('Enter');
  await newProject(page);
  await page.getByLabel('Project name').fill('Second kitchen');
  await page.getByLabel('Project name').press('Enter');
  await placeCabinet(page, 'B24');
  await page.getByRole('button', { name: 'Projects' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back up all projects' }).click();
  const file = await (await download).path();

  const other = await browser.newContext();
  const there = await other.newPage();
  await servePhotos(there);
  await there.addInitScript(() => {
    if (localStorage.getItem('kd.projects') === null) localStorage.setItem('kd.projects', '{}');
  });
  await there.goto(page.url());
  const open = async () => {
    await there.getByRole('button', { name: 'Projects' }).click();
    const chooser = there.waitForEvent('filechooser');
    await there.getByRole('button', { name: 'Open from file' }).click();
    await (await chooser).setFiles(file);
  };
  await open();
  await expect(there.locator('#toast')).toContainText('2 projects added');
  expect(await there.evaluate(() => localStorage.getItem('kd.settings'))).toContain(
    'Test Kitchens',
  );
  const rows = there.locator('#modal tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: 'First kitchen' })).toContainText('20 items');
  await rows.filter({ hasText: 'Second kitchen' }).getByRole('button', { name: 'Open' }).click();
  await expect(planItems(there)).toHaveCount(1);

  // The version that was changed here stays, and the one from the backup is added beside it.
  await there.getByLabel('Project name').fill('Second kitchen, changed');
  await there.getByLabel('Project name').press('Enter');
  await open();
  await expect(there.locator('#toast')).toContainText('1 was already here');
  await expect(rows.filter({ hasText: 'Second kitchen, changed' })).toHaveCount(1);
  await expect(rows.filter({ hasText: 'Second kitchen (from backup)' })).toHaveCount(1);
  await other.close();
});

test('the open project can be deleted, also when it is the only one', async ({ page }) => {
  await newProject(page);
  await page.getByLabel('Project name').fill('Old layout');
  await page.getByLabel('Project name').press('Enter');
  const rows = page.locator('#modal tr');
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(rows).toHaveCount(2);

  // No is no.
  page.once('dialog', (dialog) => void dialog.dismiss());
  await rows.filter({ hasText: 'Old layout' }).getByRole('button', { name: 'Delete' }).click();
  await expect(rows).toHaveCount(2);

  // Another project opens in its place.
  page.on('dialog', (dialog) => void dialog.accept());
  await rows.filter({ hasText: 'Old layout' }).getByRole('button', { name: 'Delete' }).click();
  await expect(rows).toHaveCount(1);
  await expect(page.getByLabel('Project name')).toHaveValue('Sample kitchen');

  // After the last one there is an empty one, and nothing comes back.
  await rows.getByRole('button', { name: 'Delete' }).click();
  await expect(rows).toHaveCount(1);
  await expect(page.getByLabel('Project name')).toHaveValue('New project');
  await page.reload();
  await expect(page.getByLabel('Project name')).toHaveValue('New project');
  await expect(planItems(page)).toHaveCount(0);
});

test('the old room can be deleted, and the new walls become the room', async ({ page }) => {
  const room = () =>
    page.evaluate(() => {
      const all = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
        string,
        {
          room: { w: number; d: number; pts?: { open?: boolean }[] };
          walls: unknown[];
          items: unknown[];
        }
      >;
      const p = all[JSON.parse(localStorage.getItem('kd.last') ?? '""') as string];
      return {
        size: [p?.room.w, p?.room.d],
        solid: p?.room.pts ? p.room.pts.filter((q) => !q.open).length : 4,
        walls: p?.walls.length,
        items: p?.items.length,
      };
    });
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.locator('#svg').hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  // The room has a kitchen in it, so a new box stands beside it.
  await pickShape(page, 'Box', '150', '125');
  await clickPlan(page, 300, 70);
  await expect.poll(room).toMatchObject({ size: [156, 150], solid: 4, walls: 4 });

  // One outside wall goes with Delete, like any other wall.
  await clickPlan(page, 60, 152);
  await page.keyboard.press('Delete');
  await expect.poll(room).toMatchObject({ solid: 3 });
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(room).toMatchObject({ solid: 4 });

  // The whole room: it asks first, because the kitchen goes too.
  await page.keyboard.press('Escape');
  const remove = page.getByRole('button', { name: 'Delete this room' });
  page.once('dialog', (dialog) => void dialog.dismiss());
  await remove.click();
  await expect.poll(room).toMatchObject({ size: [156, 150], solid: 4 });
  page.once('dialog', (dialog) => {
    expect(dialog.message()).toContain('in it');
    void dialog.accept();
  });
  await remove.click();
  await expect.poll(room).toMatchObject({ solid: 0, walls: 4, items: 0 });
  const [w = 0, d = 0] = (await room()).size;
  expect(Math.abs(w - 150)).toBeLessThan(6);
  expect(Math.abs(d - 125)).toBeLessThan(6);
  await expect(remove).toHaveCount(0);

  // A corner still moves its walls, and the floor goes along.
  const corner = (await roomOf(page)).walls[1];
  if (!corner) throw new Error('The new room has no walls.');
  await dragPlan(page, [corner.bx, corner.by], [corner.bx + 20, corner.by + 10]);
  // Dragging goes in whole inches.
  await expect.poll(async () => Math.abs(((await room()).size[0] ?? 0) - w - 20)).toBeLessThan(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await room()).size[0]).toBeCloseTo(w, 3);

  // A cabinet stands in the new room without a problem, and 3D and Elevations know its walls.
  await placeCabinet(page, 'B24');
  await expect(page.locator('#svg .it.bad')).toHaveCount(0);
  await openView(page, 'Elevations');
  await expect(
    page.locator('#main').getByRole('button', { name: 'Wall A', exact: true }),
  ).toHaveCount(1);
  await openView(page, 'Plan');
  for (let n = 0; n < 2; n++) await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(room).toMatchObject({ size: [156, 150], solid: 4 });
});

test('walls move from every tab with what is connected to them, and cabinets stay', async ({
  page,
}) => {
  interface Spot {
    code: string;
    x: number;
    y: number;
  }
  const spot = (all: Spot[], code: string) => {
    const i = all.find((q) => q.code === code);
    if (!i) throw new Error('No ' + code);
    return [i.x, i.y] as const;
  };
  const before = await places(page);
  const size = (await roomOf(page)).room;

  // On the Home tab the back wall takes the whole room along. The sink stays, its window goes.
  await dragPlan(page, [100, -2.5], [110, -22.5]);
  const after = await places(page);
  const sink = [spot(before, 'SB36'), spot(after, 'SB36')] as const;
  const glass = [spot(before, 'WIN30'), spot(after, 'WIN30')] as const;
  // The corner of the room is always at 0, so what stays has other numbers now.
  expect([sink[1][0] - sink[0][0], sink[1][1] - sink[0][1]]).toEqual([-10, 20]);
  expect(glass[1]).toEqual(glass[0]);
  expect((await roomOf(page)).room).toEqual(size);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await places(page)).toEqual(before);

  // A click on a wall shows its size, also here, and its corners to pull.
  await page.keyboard.press('Escape');
  await expect(page.locator('.vx')).toHaveCount(0);
  await clickPlan(page, 100, -2.5);
  await expect(page.locator('[data-wset=len]')).toHaveValue('156"');
  await expect(page.locator('.vx')).toHaveCount(2);
  await dragPlan(page, [156, 0], [176, 0]);
  expect((await roomOf(page)).room).toMatchObject({ w: 176, d: 150 });
  expect((await roomOf(page)).room.pts).toBeUndefined();
  expect(await places(page)).toEqual(before);
  await page.locator('[data-wset=len]').fill('160');
  await page.locator('[data-wset=len]').press('Enter');
  expect((await roomOf(page)).room).toMatchObject({ w: 160, d: 150 });
});

test('a loose wall moves by itself, and connected walls move together', async ({ page }) => {
  await newProject(page);
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.locator('#svg').hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  const draw = async (...points: [number, number][]) => {
    await page.getByRole('button', { name: 'Straight wall' }).click();
    for (const [x, y] of points) await clickPlan(page, x, y);
    await page.getByRole('button', { name: 'Finish' }).click();
  };
  await draw([240, 0], [340, 0], [340, 90]);
  await draw([240, 140], [340, 140]);
  await page.getByRole('tab', { name: 'Home' }).click();
  const walls = async () => (await roomOf(page)).walls.map((w) => [w.ax, w.ay, w.bx, w.by]);
  const [a = [], b = [], c = []] = await walls();
  await dragPlan(page, [290, 140], [300, 163]);
  expect(await walls()).toEqual([a, b, [250, 163, 350, 163]]);
  expect(c).toEqual([240, 140, 340, 140]);
  await dragPlan(page, [290, 0], [320, 30]);
  expect(await walls()).toEqual([
    [270, 30, 370, 30],
    [370, 30, 370, 120],
    [250, 163, 350, 163],
  ]);
});

test('Save file saves the design, the quote or the layout by itself', async ({ page }) => {
  await page.evaluate(() => {
    const names: string[] = [];
    Object.assign(window, { names });
    window.print = () => void names.push(document.title);
    window.confirm = () => true;
  });
  const names = () => page.evaluate(() => (window as unknown as { names: string[] }).names);
  const paper = page.locator('#print');
  const save = async (what: string) => {
    await page.getByRole('button', { name: 'Save file' }).click();
    await page
      .locator('#modal')
      .getByRole('button', { name: new RegExp('^' + what + ' [TE]') })
      .click();
    await expect(page.locator('#modal .box')).toHaveCount(0);
  };
  const download = page.waitForEvent('download');
  await save('Design file');
  expect((await download).suggestedFilename()).toBe('Sample kitchen.cabinet.json');

  await save('Layout');
  await expect.poll(names).toEqual(['Sample kitchen - Layout']);
  await expect(paper.locator('svg.dw')).toHaveCount(3);
  await expect(paper).not.toContainText('$');
  await expect(paper).not.toContainText('Item list');

  await save('Quote only');
  await expect.poll(names).toHaveLength(2);
  expect((await names())[1]).toBe('Sample kitchen - Quote');
  await expect(paper).toContainText('Item list');
  await expect(paper.locator('svg.dw')).toHaveCount(0);

  await save('Quote and layout');
  await expect.poll(names).toHaveLength(3);
  await expect(paper).toContainText('Item list');
  await expect(paper.locator('svg.dw')).toHaveCount(3);
});

test('opening an older file asks before it replaces later work', async ({ page }) => {
  await newProject(page);
  await placeCabinet(page, 'B24');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save file' }).click();
  await page.getByRole('button', { name: 'Design file' }).click();
  const file = await (await download).path();
  await placeCabinet(page, 'B30');
  const drawn = await planItems(page).count();
  expect(drawn).toBe(2);
  const open = async (yes: boolean) => {
    page.once('dialog', (dialog) => {
      expect(dialog.message()).toContain('newer changes');
      void (yes ? dialog.accept() : dialog.dismiss());
    });
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Open file' }).click();
    await (await chooser).setFiles(file);
  };
  await open(false);
  await expect(page.getByLabel('Project name')).toHaveValue('New project (from file)');
  await expect(planItems(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Projects' }).click();
  const mine = page.locator('#modal tbody tr').filter({ hasText: '2 items' });
  await mine.getByRole('button', { name: 'Open' }).click();
  await expect(planItems(page)).toHaveCount(2);
  await open(true);
  await expect(page.getByLabel('Project name')).toHaveValue('New project');
  await expect(planItems(page)).toHaveCount(1);
});

test('the handle of an inside corner cabinet is at its outer end, away from the hinges', async ({
  page,
}) => {
  await newProject(page);
  await placeAt(page, 'WER2430', 12, 12);
  const handle = () =>
      page
        .locator('#svg g.it rect.dk')
        .evaluateAll((a) => a.map((r) => Number(r.getAttribute('x')))),
    hinge = page.locator('#props').getByLabel('hinge');
  // Its right leaf stands along the back wall, from 12 to 24 inches.
  await openView(page, 'Elevations');
  expect((await handle())[0]).toBeGreaterThan(21);
  await openView(page, 'Plan');
  await hinge.selectOption('Right');
  await openView(page, 'Elevations');
  // Now it is on the other leaf, which stands along the other wall.
  expect(await handle()).toEqual([]);
  await page.locator('[data-act="wall"]').last().click();
  const other = await handle();
  expect(other).toHaveLength(1);
  expect(other[0]).toBeLessThan(3);
});

test('the ceiling of the 3D view can be turned off', async ({ page }) => {
  await openView(page, '3D');
  const button = page.locator('#main').getByRole('button', { name: 'Ceiling' }),
    box = page.locator('#props').getByLabel('Ceiling in 3D');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(box).toBeChecked();
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
});

test('tiles have a pattern, a color and a grout, on the backsplash and the floor', async ({
  page,
}) => {
  const props = page.locator('#props'),
    tile = page.locator('#main tr').filter({ hasText: 'TILE' }),
    style = () =>
      page.evaluate(() => {
        const all = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
          string,
          { style: Record<string, string> }
        >;
        return all[JSON.parse(localStorage.getItem('kd.last') ?? '""') as string]?.style;
      });
  await props.getByLabel('Backsplash', { exact: true }).selectOption('Herringbone tile 2×6');
  await props.getByLabel('Tile color: Sage green', { exact: true }).click();
  await props.getByLabel('Grout', { exact: true }).selectOption('Charcoal');
  await openView(page, 'Price list');
  await expect(tile).toContainText('Sage green herringbone tile 2×6 backsplash');
  await openView(page, 'Plan');

  await props.getByLabel('Tile color: any other', { exact: true }).fill('#ff8800');
  await props.getByRole('button', { name: 'Checkered tile 12×12' }).click();
  await page.getByRole('tab', { name: 'Surfaces' }).click();
  const floor = page
    .locator('#ribbon .rg, #ribbon fieldset, #ribbon div')
    .filter({ hasText: 'Flooring' })
    .last();
  await expect(floor).toBeVisible();
  await page.locator('#ribbon [data-set="style.ftile"]').selectOption('Navy');
  expect(await style()).toMatchObject({
    splash: 'herring',
    tile: '#ff8800',
    grout: '#4c4d4f',
    floor: 'check',
    ftile: '#27384f',
  });
  await expect(page.locator('#ribbon [data-set="style.tile"] option:checked')).toHaveText(
    'Custom color',
  );

  // Without tiles there is nothing to color.
  await props.getByLabel('Backsplash', { exact: true }).selectOption('none');
  await expect(props.getByLabel('Grout', { exact: true })).toHaveCount(0);
});

test('handles, countertop, floor and wall paint have many choices, with names, on drawn walls', async ({
  page,
}) => {
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.locator('#svg').hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  await pickShape(page, 'Box', '150', '125');
  await clickPlan(page, 300, 70);
  await expect.poll(async () => (await roomOf(page)).walls.length).toBe(4);
  await page.keyboard.press('Escape');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete this room' }).click();
  const [back] = (await roomOf(page)).walls.toSorted((a, b) => a.ay + a.by - b.ay - b.by);
  if (!back) throw new Error('The new room has no walls.');
  await placeAt(page, 'B18', (back.ax + back.bx) / 2, back.ay + 15);
  const props = page.locator('#props'),
    ribbon = page.locator('#ribbon'),
    marks = async () => {
      await openView(page, 'Elevations');
      const n = [
        await page.locator('#svg g.it rect.dk').count(),
        await page.locator('#svg g.it circle.dk').count(),
        await page.locator('#svg g.it path.dk').count(),
      ];
      await openView(page, 'Plan');
      return n;
    },
    style = async () => ((await saved(page)) as unknown as { style: Record<string, string> }).style;
  // An older design has no shape: slim bars on the door and on the drawer.
  expect((await style()).hshape).toBeUndefined();
  expect(await marks()).toEqual([2, 0, 0]);

  await page.keyboard.press('Escape');
  await props.getByRole('button', { name: 'Cup pulls and knobs' }).click();
  await props.getByRole('button', { name: 'Champagne bronze' }).click();
  // A knob on the door and a cup on the drawer.
  expect(await marks()).toEqual([0, 1, 1]);

  // All of them with their names, from the right and from the Surfaces tab.
  const all = page.getByRole('dialog');
  await props.getByRole('button', { name: 'Show all: countertop' }).click();
  await expect(all.getByRole('button', { name: 'Marble' })).toHaveAttribute('aria-pressed', 'true');
  await all.getByRole('button', { name: 'White, gold veins' }).click();
  await expect(all).toHaveCount(0);
  await page.getByRole('tab', { name: 'Surfaces' }).click();
  await ribbon.getByRole('button', { name: 'Show all with names: floor' }).click();
  await all.getByRole('button', { name: 'Herringbone oak' }).click();
  await ribbon.locator('select[data-set="style.paint"]').selectOption('Sage green');
  expect(await style()).toMatchObject({
    counter: 'goldvein',
    floor: 'herringoak',
    handle: 'champagne',
    hshape: 'cup',
    paint: 'sage',
  });
  await props.getByLabel('Wall paint: any other').fill('#336699');
  await expect(ribbon.locator('select[data-set="style.paint"] option:checked')).toHaveText(
    'Custom color',
  );

  // The names are on the price list and on the quote.
  const names = [
    'Countertop: White, gold veins',
    'Handles: Cup pulls and knobs, champagne bronze',
    'Floor: Herringbone oak',
    'Wall paint: Custom color #336699',
  ];
  await openView(page, 'Price list');
  for (const name of names) await expect(page.locator('#main .fins')).toContainText(name);
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await page.getByRole('button', { name: 'Print quote / PDF' }).click();
  for (const name of names) await expect(page.locator('#print .fins')).toContainText(name);

  // The 3D view draws them. Without handles there is no shape to choose.
  await openView(page, '3D');
  await expect(page.locator('#main canvas').first()).toBeVisible();
  // The sharp picture of a countertop is drawn in the background and then changes what is on the screen.
  const look = () => page.locator('#main canvas').first().screenshot(),
    before = await look();
  await props.getByRole('button', { name: 'Quartzite, gray and sage layers' }).click();
  expect((await style()).counter).toBe('sagequartzite');
  await expect.poll(() => page.workers().length).toBeGreaterThan(0);
  await expect.poll(async () => (await look()).equals(before)).toBe(false);
  await props.getByRole('button', { name: 'None', exact: true }).click();
  await expect(props.getByRole('button', { name: 'Round knobs' })).toHaveCount(0);
});

test('a 4" backsplash is part of the countertop', async ({ page }) => {
  const splash = page.getByLabel('Backsplash', { exact: true }),
    row = (code: string) =>
      page.locator('.sheet').first().getByRole('row').filter({ hasText: code });
  await removeCabinetPrices(page);
  await openView(page, 'Price list');
  for (const label of ['Backsplash tile $/sq ft', 'Counter $/sq ft']) {
    await page.getByLabel(label).fill('50');
    await page.getByLabel(label).press('Enter');
  }
  await expect(row('COUNTER')).toContainText('Marble, 41.7 sq ft');
  await splash.selectOption({ label: '4" countertop' });
  // By hand: 54" and 36" beside the range and 111" on the window wall, 4" high: 5.6 sq ft more.
  await expect(row('COUNTER')).toContainText('Marble, 47.3 sq ft, with 4" backsplash');
  await expect(row('COUNTER')).toContainText('$2,364.32');
  await expect(row('TILE')).toHaveCount(0);
  await expect(page.locator('.tot tr.g .num')).toHaveText('$2,364.32');

  await openView(page, 'Elevations');
  await expect(page.locator('#svg .strip')).toHaveCount(2);
  await page.getByRole('button', { name: 'Left', exact: true }).click();
  await expect(page.locator('#svg .strip')).toHaveCount(1);
  await expect(page.locator('#svg .strip')).toHaveAttribute('width', '111');

  await openView(page, '3D');
  const canvas = page.locator('#gl canvas');
  await expect(canvas).toBeVisible();
  const strip = await canvas.screenshot();
  await splash.selectOption('none');
  await expect(async () => {
    expect((await canvas.screenshot()).equals(strip)).toBe(false);
  }).toPass();
});

test('a 4" backsplash follows a separate countertop piece', async ({ page }) => {
  await newProject(page);
  await page.getByRole('tab', { name: 'Surfaces' }).click();
  await page.getByLabel('Backsplash', { exact: true }).selectOption('4in');
  await page.getByRole('button', { name: 'Add piece' }).click();
  await clickPlan(page, 72, 8);
  await expect(page.locator('#svg .it.top')).toHaveCount(1);
  await openView(page, 'Price list');
  // 48" x 25 1/2" and 48" x 4".
  await expect(page.locator('#main')).toContainText('White quartz, 9.8 sq ft, with 4" backsplash');
});

test('moldings and accessories are part of the design and of the price list', async ({ page }) => {
  await page.getByRole('tab', { name: 'Items' }).click();
  await placeAt(page, 'CM', 100, 14);
  await expect(page.locator('#props').getByLabel('Length')).toHaveValue('36"');
  await expect(page.locator('#svg .mold')).toHaveCount(1);
  await placeAt(page, 'ROT18', 45, 16);
  await expect(page.locator('#props')).toContainText('ROT18');
  await page.locator('#ribbon').getByRole('button', { name: 'Toe kick' }).click();
  await expect(page.locator('#svg .mold')).toHaveCount(6);

  await openView(page, 'Price list');
  const row = (code: string) =>
    page.locator('.sheet').first().getByRole('row').filter({ hasText: code });
  await expect(row('ROT18').locator('td').nth(4)).toHaveText('1');
  await expect(row('CM').locator('td').nth(4)).toHaveText('1');
  // The same number of toe kicks as when they were added automatically.
  await expect(row('TK8').locator('td').nth(4)).toHaveText('3');

  await openView(page, 'Elevations');
  await expect(page.locator('#svg .mold')).toHaveCount(3);
  await openView(page, '3D');
  await expect(page.locator('#gl canvas')).toBeVisible();

  // A molding goes away together with its cabinet.
  await openView(page, 'Plan');
  await clickPlan(page, 100, 6);
  await page.keyboard.press('Delete');
  await expect(page.locator('#svg .mold')).toHaveCount(5);
});

/** Presses at one point of the screen and lets go at another. */
async function dragBy(page: Page, handle: Locator, dx: number, dy: number) {
  const box = await handle.boundingBox();
  const [x, y] = [(box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
}

test('scribe, corner and other moldings go on a cabinet with a check mark and follow it', async ({
  page,
}) => {
  await newProject(page);
  await placeAt(page, 'B24', 60, 60);
  const props = page.locator('#props'),
    mold = page.locator('#svg .mold'),
    box = props.locator('section').filter({ has: page.getByRole('heading', { name: 'Moldings' }) });
  await box.getByLabel('Outside corner').check();
  await expect(mold).toHaveCount(2);
  // The toe kick is there by itself. Without the switch it is one like the others.
  await expect(box.getByLabel('Toe kick')).toBeChecked();
  await page.keyboard.press('Escape');
  await props.getByLabel('Toe kick').uncheck();
  await clickPlan(page, 60, 60);
  await box.getByLabel('Toe kick').check();
  await box.getByLabel('Furniture base').check();
  await expect(mold).toHaveCount(4);
  // Crown and light rail are for other cabinets.
  await expect(box.getByLabel('Light rail')).toHaveCount(0);

  const left = async () =>
    Math.min(...(await mold.evaluateAll((a) => a.map((q) => q.getBoundingClientRect().left))));
  const before = await left();
  for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight');
  await expect(mold).toHaveCount(4);
  expect(await left()).toBeGreaterThan(before + 1);

  await box.getByLabel('Outside corner').uncheck();
  await expect(mold).toHaveCount(2);
  await page.keyboard.press('Delete');
  await expect(mold).toHaveCount(0);
});

/** The project on the screen, as it is saved. */
function saved(page: Page) {
  return page.evaluate(() => {
    const id = JSON.parse(localStorage.getItem('kd.last') ?? '""') as string;
    return (
      JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
        string,
        {
          opts: { edge?: string };
          items: { code: string; open?: number; pull?: number; edge?: string }[];
        }
      >
    )[id];
  });
}

test('doors open to an angle, and roll-out trays come out', async ({ page }) => {
  await newProject(page);
  await placeCabinet(page, 'B24');
  const props = page.locator('#props'),
    cabinet = async () => (await saved(page))?.items.find(({ code }) => code === 'B24');
  await props.getByRole('button', { name: 'Add roll-out tray' }).click();
  await props.getByRole('button', { name: 'One more ROT24' }).click();
  await expect(props.getByLabel('Pull out the trays')).toHaveCount(0);
  await props.getByLabel('Door angle').fill('95');
  await props.getByLabel('Door angle').press('Enter');
  await props.getByLabel('Pull out the trays').fill('12');
  await props.getByLabel('Pull out the trays').press('Enter');
  expect(await cabinet()).toMatchObject({ open: 95, pull: 12 });

  // A door that is nearly closed has no room for a tray, and nothing opens too far.
  await props.getByLabel('Door angle').fill('30');
  await props.getByLabel('Door angle').press('Enter');
  expect(await cabinet()).toMatchObject({ open: 30 });
  expect(await cabinet()).not.toHaveProperty('pull');
  await props.getByLabel('Door angle').fill('400');
  await props.getByLabel('Door angle').press('Enter');
  await expect(props.getByLabel('Door angle')).toHaveValue(/^30/);

  // All at once.
  await page.getByRole('tab', { name: 'Presentation' }).click();
  const ribbon = page.locator('#ribbon');
  await ribbon.getByRole('button', { name: 'Close doors' }).click();
  expect(await cabinet()).not.toHaveProperty('open');
  await ribbon.getByLabel('Open to angle').fill('110');
  await ribbon.getByLabel('Open to angle').press('Enter');
  await ribbon.getByRole('button', { name: 'Open doors' }).click();
  expect(await cabinet()).toMatchObject({ open: 110 });
  await openView(page, '3D');
  await expect(page.locator('#gl canvas')).toBeVisible();
});

interface Fall {
  id: string;
  type: string;
  x: number;
  y: number;
  d: number;
  h: number;
  w: number;
}
async function falls(page: Page) {
  return ((await saved(page))?.items as unknown as Fall[]).filter(({ type }) => type === 'fall');
}

test('a waterfall covers the end of a countertop, gets another width and joins again', async ({
  page,
}) => {
  await page.getByRole('tab', { name: 'Surfaces' }).click();
  await clickPlan(page, 80, 88);
  const props = page.locator('#props'),
    joined = props.getByText('Joined to the countertop with a mitered corner.');
  await props.getByRole('button', { name: 'Add waterfall' }).click();
  await expect(joined).toBeVisible();
  const [first] = await falls(page);
  expect(first).toMatchObject({ d: 25.5, h: 36, w: 1.5 });

  await props.getByLabel('Width').fill('20');
  await props.getByLabel('Width').press('Enter');
  expect((await falls(page))[0]).toMatchObject({ d: 20 });
  await expect(joined).toBeVisible();
  await page.keyboard.press('Control+z');
  expect((await falls(page))[0]).toMatchObject({ d: 25.5 });

  // Away from the countertop it stands alone, here with its back to the wall. Brought back it joins again.
  await clickPlan(page, first?.x ?? 0, 88);
  await expect(joined).toBeVisible();
  const x = first?.x ?? 0;
  await dragPlan(page, [x, 88], [x + 14, 88]);
  await expect(joined).toHaveCount(0);
  const [away] = await falls(page);
  await dragPlan(page, [away?.x ?? 0, away?.y ?? 0], [x + 3, 88]);
  await expect(joined).toBeVisible();
  expect((await falls(page))[0]?.x).toBeCloseTo(x, 3);

  // The other end is the next free one, and then there is none left.
  await page.locator('#ribbon').getByRole('button', { name: 'Add waterfall' }).click();
  expect(await falls(page)).toHaveLength(2);
  await expect(joined).toBeVisible();
});

test('waterfalls are on the countertop list and in the square feet', async ({ page }) => {
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await page.getByRole('tab', { name: 'Surfaces' }).click();
  await clickPlan(page, 80, 88);
  await page.locator('#props').getByRole('button', { name: 'Add waterfall' }).click();
  await openView(page, 'Price list');
  await page.getByRole('button', { name: 'Print countertop list' }).click();
  const rows = page.locator('#print tbody tr');
  await expect(rows.filter({ hasText: 'waterfall side' })).toContainText('Mitered. Add 1 1/2"');
  const feet = (await rows.locator('td:last-child').allTextContents()).map(Number),
    total = feet.pop() ?? 0;
  expect(Math.abs(feet.reduce((a, b) => a + b, 0) - total)).toBeLessThan(0.3);
});

test('a bar wall is low, has a top that can be changed, and survives a mirror', async ({
  page,
}) => {
  await newProject(page);
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await pickShape(page, 'Box', '150', '125');
  await clickPlan(page, 72, 60);
  await page.getByRole('button', { name: 'Draw bar wall' }).click();
  await clickPlan(page, 40, 60);
  await clickPlan(page, 100, 60);
  await page.keyboard.press('Enter');
  const props = page.locator('#props'),
    bar = async () =>
      (
        (await roomOf(page)).walls as unknown as {
          h: number | null;
          cap?: { a: number; b: number };
        }[]
      ).find(({ cap }) => cap);
  expect(await bar()).toMatchObject({ h: 42, cap: { a: 5.75, b: 5.75 } });
  await expect(page.locator('#svg .cap')).toHaveCount(1);
  await props.getByLabel('Height').fill('40');
  await props.getByLabel('Height').press('Enter');
  await props.getByLabel('Out on this side').fill('10');
  await props.getByLabel('Out on this side').press('Enter');
  const now = await bar();
  expect(now?.h).toBe(40);
  expect([now?.cap?.a, now?.cap?.b].sort()).toEqual([10, 5.75]);
  await openView(page, '3D');
  await expect(page.locator('#gl canvas')).toBeVisible();
  await openView(page, 'Plan');
  await page.getByRole('tab', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Mirror room' }).click();
  await expect(page.locator('#svg .cap')).toHaveCount(1);
  expect((await bar())?.cap).toMatchObject(now?.cap ?? {});
});

test('drawers open one by one or all at once, and only 3D shows it', async ({ page }) => {
  await newProject(page);
  await placeCabinet(page, 'DB18-3');
  const props = page.locator('#props'),
    slid = async () =>
      (await saved(page))?.items.find(({ code }) => code === 'DB18-3') as { slid?: number[] };
  const plan = await page.locator('#svg').innerHTML();
  await props.getByRole('checkbox', { name: 'Bottom', exact: true }).check();
  expect((await slid()).slid).toHaveLength(1);
  expect(await page.locator('#svg').innerHTML()).toBe(plan);
  await props.getByRole('checkbox', { name: 'Top', exact: true }).check();
  expect((await slid()).slid).toHaveLength(2);

  // All at once, for the whole kitchen, and back.
  await page.getByRole('tab', { name: 'Presentation' }).click();
  const ribbon = page.locator('#ribbon');
  await ribbon.getByRole('button', { name: 'Close drawers' }).click();
  expect(await slid()).not.toHaveProperty('slid');
  await openView(page, '3D');
  const canvas = page.locator('#gl canvas');
  await expect(canvas).toBeVisible();
  await ribbon.getByRole('button', { name: 'Open drawers' }).click();
  expect((await slid()).slid).toHaveLength(3);
  await expect(ribbon.getByRole('button', { name: 'Close drawers' })).toBeVisible();
});

test('photos have no big plant on the floor unless it is asked for', async ({ page }) => {
  await fakeRenders(page);
  await page.reload();
  await makeRender(page);
  const plants = page.getByRole('checkbox', { name: 'Floor plants' }),
    kept = () =>
      page.evaluate(
        () =>
          (JSON.parse(localStorage.getItem('kd.render') ?? '{}') as { plants?: boolean }).plants,
      );
  await expect(plants).not.toBeChecked();
  await plants.check();
  expect(await kept()).toBe(true);
  await page.getByRole('checkbox', { name: 'Decor' }).uncheck();
  await expect(plants).toBeDisabled();
});

test('a countertop gets another edge, in the whole kitchen or on one cabinet', async ({ page }) => {
  await page.getByRole('tab', { name: 'Surfaces' }).click();
  await page.locator('#ribbon').getByLabel('Countertop edge').selectOption('Ogee');
  expect((await saved(page))?.opts.edge).toBe('ogee');
  await openView(page, 'Price list');
  await expect(page.locator('#main')).toContainText('ogee edge');
  await openView(page, 'Plan');
  await page.getByRole('tab', { name: 'Home' }).click();
  await clickPlan(page, 45, 16);
  await page.locator('#props').getByLabel('Countertop edge').selectOption('Full bullnose');
  expect((await saved(page))?.items.filter(({ edge }) => edge === 'full')).toHaveLength(1);
  await openView(page, 'Price list');
  await expect(page.locator('#main')).toContainText(/bullnose/);
});

test('a right-click on a molding lets its ends be dragged', async ({ page }) => {
  const length = page.locator('#props').getByLabel('Length');
  const end = (k: string) => page.locator(`#svg .vx[data-mz="${k}"]`);
  await page.getByRole('tab', { name: 'Items' }).click();
  // On the 36" wall cabinet to the right of the range.
  await placeAt(page, 'CM', 100, 14);
  await expect(length).toHaveValue('36"');
  await expect(end('r')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Its middle, on the front of the cabinet.
  const mold = page.locator('#svg .mold .hit');
  const middle = async () => {
    const box = await mold.boundingBox();
    return [(box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2] as const;
  };
  await page.mouse.click(...(await middle()), { button: 'right' });
  await expect(page.locator('#svg')).toContainText('Drag here');
  // Only now: a tab with more buttons can leave less room for the plan.
  const inch = await page
    .locator('#svg')
    .evaluate((svg) => (svg as unknown as SVGSVGElement).getScreenCTM()?.a ?? 0);
  await dragBy(page, end('r'), -10 * inch, 0);
  await expect(length).toHaveValue('26"');

  // It still follows its cabinet, also when that moves.
  await expect(page.locator('#props')).toContainText('It follows its cabinets');
  await page.keyboard.press('Control+z');
  await expect(length).toHaveValue('36"');
  await page.keyboard.press('Control+y');
  await expect(length).toHaveValue('26"');

  // It goes past the end of the cabinet without sticking there, in steps of half an inch.
  await dragBy(page, end('r'), 10.5 * inch, 0);
  await expect(length).toHaveValue('36 1/2"');
  await dragBy(page, end('r'), 6.5 * inch, 0);
  await expect(length).toHaveValue('43"');
  await dragBy(page, end('r'), -17 * inch, 0);
  await expect(length).toHaveValue('26"');

  // The same in Elevations.
  await openView(page, 'Elevations');
  await expect(end('r')).toHaveCount(1);
  const wall = await page
    .locator('#svg')
    .evaluate((svg) => (svg as unknown as SVGSVGElement).getScreenCTM()?.a ?? 0);
  await dragBy(page, end('l'), 6 * wall, 0);
  await expect(length).toHaveValue('20"');
  await dragBy(page, end('l'), -7 * wall, 0);
  await expect(length).toHaveValue('27"');
  await page.getByRole('button', { name: 'Fit to cabinets' }).click();
  await expect(length).toHaveValue('36"');

  // A right drag still moves the view, and selects nothing.
  await openView(page, 'Plan');
  await page.keyboard.press('Escape');
  const [x, y] = await middle();
  await page.mouse.move(x, y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(x + 60, y + 40, { steps: 4 });
  await page.mouse.up({ button: 'right' });
  await expect(page.locator('#svg .it.sel')).toHaveCount(0);
  expect((await middle())[0]).toBeCloseTo(x + 60, 0);
});

test('a dishwasher return panel has its side away from the dishwasher, or where the user wants it', async ({
  page,
}) => {
  await newProject(page);
  await page.getByRole('tab', { name: 'Items' }).click();
  await placeAt(page, 'DW24', 60, 12);
  await placeAt(page, 'DWR3', 73.5, 12);
  const side = page.locator('#props').getByLabel('Side panel');
  await expect(side).toHaveValue('R');
  await side.selectOption('Left');
  await expect(side).toHaveValue('L');
  const last = (await saved(page))?.items.at(-1);
  expect(last).toMatchObject({ code: 'DWR3', ret: 'L' });
  await page.keyboard.press('Control+z');
  await expect(side).toHaveValue('R');
  // A real filler is one board and has no side.
  await placeAt(page, 'WF342', 90, 12);
  await expect(side).toHaveCount(0);
});

test('a wall cabinet just above the floor gets the moldings on the floor', async ({ page }) => {
  await newProject(page);
  await placeAt(page, 'W3030', 60, 60);
  const props = page.locator('#props'),
    box = props.locator('section').filter({ has: page.getByRole('heading', { name: 'Moldings' }) });
  await expect(box.getByLabel('Furniture base')).toHaveCount(0);
  await props.getByLabel('From floor').fill('4 1/2');
  await props.getByLabel('From floor').press('Enter');
  await box.getByLabel('Furniture base').check();
  await expect(page.locator('#svg .mold')).toHaveCount(1);
  const last = (await saved(page))?.items.at(-1);
  expect(last).toMatchObject({ code: 'FBM8', z: 0, w: 30, rl: 12, rr: 12 });
});

test('the handles of a cabinet are up near the floor, or where the user wants them', async ({
  page,
}) => {
  await newProject(page);
  await placeAt(page, 'W3030', 60, 12);
  const props = page.locator('#props'),
    handles = props.getByLabel('Handles'),
    knob = async () => {
      await openView(page, 'Elevations');
      const y = await page
        .locator('#svg g.it rect.dk')
        .first()
        .evaluate((r) => Number(r.getAttribute('y')));
      await openView(page, 'Plan');
      return y;
    };
  // On an elevation 0 is the top of the cabinet. One that hangs has its handles down.
  expect(await knob()).toBeCloseTo(22);
  await props.getByLabel('From floor').fill('4 1/2');
  await props.getByLabel('From floor').press('Enter');
  expect(await knob()).toBeCloseTo(3);
  await handles.selectOption('Middle');
  expect(await knob()).toBeCloseTo(12.5);
  await handles.selectOption('Down');
  expect(await knob()).toBeCloseTo(22);

  // Several cabinets at once.
  await placeAt(page, 'W3030', 100, 12);
  await page.keyboard.press('Control+a');
  await expect(props).toContainText('2 items selected');
  await handles.selectOption('Up');
  const items = async () =>
    (await saved(page))?.items as unknown as { knob?: string; color?: string }[];
  expect((await items()).map((i) => i.knob)).toEqual(['top', 'top']);
});

test('Ctrl and a click adds to the selection or takes out, in every view', async ({ page }) => {
  await newProject(page);
  for (const x of [40, 80, 120]) await placeAt(page, 'W3030', x, 6);
  const props = page.locator('#props'),
    ctrl = async (x: number) => {
      await page.keyboard.down('Control');
      await clickPlan(page, x, 6);
      await page.keyboard.up('Control');
    };
  await page.keyboard.press('Control+a');
  await expect(props).toContainText('3 items selected');
  await ctrl(80);
  await expect(props).toContainText('2 items selected');
  await ctrl(80);
  await expect(props).toContainText('3 items selected');

  await openView(page, 'Elevations');
  const cab = page.locator('#svg g.it');
  await cab.nth(0).click({ modifiers: ['Control'] });
  await expect(props).toContainText('2 items selected');
  await cab.nth(0).click({ modifiers: ['Control'] });
  await expect(props).toContainText('3 items selected');
  await cab.nth(1).click();
  await expect(props).not.toContainText('items selected');
});

test('all selected cabinets get their color at once', async ({ page }) => {
  await newProject(page);
  for (const x of [40, 80, 120]) await placeAt(page, 'W3030', x, 12);
  const color = page.locator('#props').getByLabel('Cabinet color'),
    colors = async () =>
      ((await saved(page))?.items as unknown as { color?: string }[]).map((i) => i.color ?? '');
  // The last one, which is still selected, gets its own color first.
  await color.selectOption('SW');
  await page.keyboard.press('Control+a');
  await expect(page.locator('#props')).toContainText('3 items selected');
  await expect(color.locator('option:checked')).toHaveText('Different');
  await color.selectOption('SE');
  expect(await colors()).toEqual(['SE', 'SE', 'SE']);
  await expect(color).toHaveValue('SE');
  await page.keyboard.press('Control+z');
  expect(await colors()).toEqual(['', '', 'SW']);
  await page.keyboard.press('Control+a');
  await color.selectOption('Same as kitchen');
  expect(await colors()).toEqual(['', '', '']);
});

test('panels and fillers are resized by dragging their sides, on the plan and in Elevations', async ({
  page,
}) => {
  await newProject(page);
  await placeAt(page, 'RRP9624', 60, 12);
  const side = (k: string) => page.locator(`#svg .vx[data-cz="${k}"]`),
    panel = async () =>
      (await saved(page))?.items.at(-1) as unknown as Record<'w' | 'h' | 'd' | 'y' | 'z', number>;
  // Nobody cuts the thickness of a board.
  await expect(side('f')).toHaveCount(1);
  await expect(side('l')).toHaveCount(0);
  const before = await panel();
  await dragBy(page, side('f'), 0, 30);
  const deep = await panel();
  expect(deep.d).toBeGreaterThan(24);
  expect((deep.d * 4) % 1).toBe(0);
  expect(deep.y - deep.d / 2).toBeCloseTo(before.y - before.d / 2);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await panel()).d).toBe(24);

  await openView(page, 'Elevations');
  await dragBy(page, side('t'), 0, 40);
  const low = await panel();
  expect(low.h).toBeLessThan(96);
  expect(low.z).toBe(0);

  // A filler is as wide as the user drags it.
  await openView(page, 'Plan');
  await placeAt(page, 'WF342', 100, 12);
  await expect(side('f')).toHaveCount(0);
  await dragBy(page, side('r'), 12, 0);
  expect((await panel()).w).toBeGreaterThan(3);
});

test('the panels beside the drawing get wider by dragging and stay so', async ({ page }) => {
  await newProject(page);
  const width = (id: string) =>
      page.locator(id).evaluate((a) => Math.round(a.getBoundingClientRect().width)),
    line = page.getByRole('separator', { name: 'Width of the right panel' });
  await dragBy(page, line, -100, 0);
  await expect.poll(() => width('#props')).toBe(376);
  await dragBy(page, page.getByRole('separator', { name: 'Width of the left panel' }), 60, 0);
  await expect.poll(() => width('#lib')).toBe(324);
  await page.reload();
  await expect.poll(() => width('#props')).toBe(376);
  await line.dblclick();
  await expect.poll(() => width('#props')).toBe(276);
  await expect.poll(() => width('#lib')).toBe(324);
});

/** An empty room of four drawn walls, 150" by 125" inside, and the middle of its back wall. */
async function drawnRoom(page: Page) {
  await newProject(page);
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.locator('#svg').hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  await placeAt(page, 'B24', 20, 100);
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await pickShape(page, 'Box', '150', '125');
  await clickPlan(page, 300, 70);
  await expect.poll(async () => (await roomOf(page)).walls.length).toBe(4);
  await page.keyboard.press('Escape');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete this room' }).click();
  const [back] = (await roomOf(page)).walls.toSorted((a, b) => a.ay + a.by - b.ay - b.by);
  if (!back) throw new Error('The new room has no walls.');
  return [(back.ax + back.bx) / 2, back.ay + 2.25] as const;
}
const screenInch = (page: Page) =>
  page.locator('#svg').evaluate((svg) => (svg as unknown as SVGSVGElement).getScreenCTM()?.a ?? 0);

test('an automatic toe kick can be seen, clicked and changed like any other molding', async ({
  page,
}) => {
  const [x, y] = await drawnRoom(page);
  // Two in a row, and one with a gap.
  for (const at of [-12, 12, 50]) await placeAt(page, 'B24', x + at, y + 12);
  await page.keyboard.press('Escape');
  const auto = page.locator('#svg .auto'),
    mold = page.locator('#svg .mold'),
    props = page.locator('#props'),
    length = props.getByLabel('Length');
  await expect(auto).toHaveCount(2);
  await expect(mold).toHaveCount(0);
  // Nothing is saved as long as nobody changes it.
  expect((await saved(page))?.items).toHaveLength(3);

  // Pressing and dragging there still moves the cabinet; a click selects the toe kick.
  const strip = y + 24 - 3.4;
  await clickPlan(page, x + 4, strip);
  await expect(props.getByRole('heading', { name: 'TK8' })).toBeVisible();
  await expect(length).toHaveValue('48"');
  await props.getByRole('button', { name: 'Resize by dragging' }).click();
  await dragBy(page, page.locator('#svg .vx[data-mz="r"]'), -10 * (await screenInch(page)), 0);
  await expect(length).toHaveValue('38"');
  await expect(mold).toHaveCount(1);
  await expect(auto).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(length).toHaveValue('48"');
  await expect(auto).toHaveCount(2);
  await page.keyboard.press('Control+y');
  await expect(length).toHaveValue('38"');

  // The switch only takes the untouched one away.
  await page.keyboard.press('Escape');
  await props.getByLabel('Toe kick').uncheck();
  await expect(auto).toHaveCount(0);
  await expect(mold).toHaveCount(1);
  await props.getByLabel('Toe kick').check();
  await expect(auto).toHaveCount(1);
  await expect(mold).toHaveCount(1);

  // A deleted one stays away until the switch is used again.
  await clickPlan(page, x + 50, strip);
  await expect(length).toHaveValue('24"');
  await page.keyboard.press('Delete');
  await expect(auto).toHaveCount(0);
  await clickPlan(page, x - 4, strip);
  await expect(length).toHaveValue('38"');
  await page.keyboard.press('Delete');
  await expect(mold).toHaveCount(0);
  await expect(auto).toHaveCount(0);
  await openView(page, 'Price list');
  await expect(page.locator('.sheet').first()).not.toContainText('TK8');
  await openView(page, 'Plan');
  await props.getByLabel('Toe kick').uncheck();
  await props.getByLabel('Toe kick').check();
  await expect(auto).toHaveCount(2);

  await dragPlan(page, [x + 50, strip], [x + 50, strip + 40]);
  await expect(props.getByRole('heading', { name: 'B24' })).toBeVisible();
  expect((await saved(page))?.items).toHaveLength(3);
});

/** Presses a mouse button at a point of the plan or the elevation, in inches. */
async function pressAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const [sx, sy] = await page.locator('#svg').evaluate(
    (svg: SVGSVGElement, [px, py]) => {
      const point = new DOMPoint(px, py).matrixTransform(svg.getScreenCTM() ?? undefined);
      return [point.x, point.y] as const;
    },
    [x, y] as const,
  );
  await page.mouse.move(sx - 6, sy - 6);
  await page.mouse.move(sx, sy);
  await page.mouse.click(sx, sy, { button });
}
interface SavedMolding {
  type: string;
  code: string;
  w: number;
  rl?: number;
  rr?: number;
  tl?: number;
  tr?: number;
  rot: number;
  x: number;
  y: number;
  side?: string;
}
/** The saved moldings, the longest first. */
const moldings = async (page: Page) =>
  ((await saved(page))?.items as unknown as SavedMolding[])
    .filter(({ type }) => type === 'molding')
    .toSorted((a, b) => b.w - a.w);

test('a right click just beside a toe kick opens its menu, and a left click there takes the cabinet', async ({
  page,
}) => {
  await drawnKitchen(page, [{ code: 'B30', type: 'base', w: 30, x: 60, y: 14.25 }]);
  await page.getByRole('tab', { name: 'Home' }).click();
  const line = await page.locator('#svg .auto .b').first().boundingBox(),
    [x, y] = line ? [line.x + line.width / 4, line.y + line.height + 3] : [0, 0],
    props = page.locator('#props');
  await page.mouse.click(x, y);
  await expect(props.locator('h3').first()).toContainText('B30');
  await page.keyboard.press('Escape');
  await page.mouse.click(x, y, { button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Add a point here' })).toBeVisible();
  await expect(props.locator('h3').first()).toContainText('TK8');
});

test('one part of a molding around an island can be deleted, and a point divides it', async ({
  page,
}) => {
  const [x, y] = await drawnRoom(page),
    mold = page.locator('#svg .mold'),
    props = page.locator('#props'),
    menu = page.getByRole('menu'),
    front = y + 84;
  for (const at of [-15, 15]) await placeAt(page, 'B30', x + at, front - 12);
  await page.keyboard.press('Escape');
  await clickPlan(page, x - 15, front - 12);
  await props.getByLabel('Furniture base').check();
  await page.keyboard.press('Escape');
  await expect(mold).toHaveCount(1);
  expect((await moldings(page))[0]).toMatchObject({ code: 'FBM8', w: 60, rl: 24, rr: 24 });

  // The left side goes, and stays away when a cabinet moves and the project is opened again.
  await pressAt(page, x - 30.4, front - 10, 'right');
  await expect(props.getByRole('button', { name: 'Left side' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await menu.getByRole('menuitem', { name: 'Delete this part' }).click();
  await expect(menu).toHaveCount(0);
  await expect(mold).toHaveCount(1);
  expect((await moldings(page))[0]).toMatchObject({ w: 60, rl: 0, rr: 24 });
  await page.keyboard.press('Control+z');
  expect((await moldings(page))[0]).toMatchObject({ rl: 24 });
  await page.keyboard.press('Control+y');
  await page.reload();
  await expect(mold).toHaveCount(1);
  expect((await moldings(page))[0]).toMatchObject({ w: 60, rl: 0, rr: 24 });

  // A point near the joint of the cabinets goes exactly there.
  await pressAt(page, x + 0.8, front + 0.4, 'right');
  await menu.getByRole('menuitem', { name: 'Add a point here' }).click();
  await expect(mold).toHaveCount(2);
  expect((await moldings(page)).map(({ w, rr }) => [w, rr])).toEqual([
    [30, 0],
    [30, 24],
  ]);

  // The Delete key takes only the part that was right-clicked: the front of the right piece.
  await pressAt(page, x + 20, front + 0.4, 'right');
  await page.keyboard.press('Delete');
  await expect(mold).toHaveCount(2);
  expect((await moldings(page)).map(({ w, side }) => [w, side])).toEqual([
    [30, undefined],
    [24, 'bs'],
  ]);
  // After a normal click it takes the whole piece.
  await pressAt(page, x + 30.4, front - 10);
  await expect(props.getByLabel('Length')).toHaveValue('24"');
  await page.keyboard.press('Delete');
  await expect(mold).toHaveCount(1);

  // The rest follows its cabinet; what was deleted does not come back.
  await dragPlan(page, [x + 15, front - 12], [x + 15, front - 40]);
  await expect(mold).toHaveCount(1);
  expect((await moldings(page))[0]?.w).toBe(30);
  await openView(page, 'Price list');
  await expect(page.locator('.sheet').first()).toContainText('FBM8');
});

test('a line goes on from a molding, square to it and with a mitered corner', async ({ page }) => {
  const [x, y] = await drawnRoom(page),
    mold = page.locator('#svg .mold'),
    props = page.locator('#props'),
    menu = page.getByRole('menu'),
    front = y + 24;
  await placeAt(page, 'B36', x, y + 12);
  await page.keyboard.press('Escape');
  await clickPlan(page, x, y + 12);
  await props.getByLabel('Furniture base').check();
  await page.keyboard.press('Escape');
  // Without its right side, a line goes from the corner into the room.
  await pressAt(page, x + 18.4, y + 10, 'right');
  await menu.getByRole('menuitem', { name: 'Delete this part' }).click();
  await pressAt(page, x + 17, front + 0.4, 'right');
  await menu.getByRole('menuitem', { name: 'Add a line from here' }).click();
  await expect(page.locator('#hint')).toContainText('Click where the line ends');
  await pressAt(page, x + 21, front + 30.2);
  await expect(mold).toHaveCount(2);
  // The next one goes on from there, until Escape.
  await pressAt(page, x + 48.1, front + 33);
  await page.keyboard.press('Escape');
  await expect(mold).toHaveCount(3);
  await expect(props.getByRole('heading', { name: 'FBM8' })).toBeVisible();
  expect((await moldings(page)).map(({ w, rot, tl, tr }) => [w, rot, tl, tr])).toEqual([
    [36, 0, 0, 90],
    [30, 90, 90, -90],
    [30, 0, -90, 0],
  ]);

  // The lines go along when the cabinet moves.
  const before = await moldings(page);
  await page.keyboard.press('Escape');
  await dragPlan(page, [x, y + 12], [x - 30, y + 12]);
  const steps = (await moldings(page)).map((m, k) => Math.round(m.x - (before[k]?.x ?? 0)));
  expect(steps[0]).toBeLessThan(-20);
  expect(new Set(steps).size).toBe(1);
  await page.keyboard.press('Control+z');
  expect(await moldings(page)).toEqual(before);

  // From the middle it makes a point there too.
  await pressAt(page, x - 10, front + 0.4, 'right');
  await menu.getByRole('menuitem', { name: 'Add a line from here' }).click();
  await pressAt(page, x - 9, front + 20);
  await page.keyboard.press('Escape');
  await expect(mold).toHaveCount(5);
});

test('a deleted part of an automatic toe kick stays away until the switch is used', async ({
  page,
}) => {
  const [x, y] = await drawnRoom(page),
    auto = page.locator('#svg .auto'),
    mold = page.locator('#svg .mold'),
    props = page.locator('#props'),
    menu = page.getByRole('menu'),
    strip = y + 24 - 3.4;
  for (const at of [-24, 0, 24]) await placeAt(page, 'B24', x + at, y + 12);
  await page.keyboard.press('Escape');
  await expect(auto).toHaveCount(1);
  // The buttons on the right do the same: the next click says where.
  await clickPlan(page, x - 20, strip);
  await props.getByRole('button', { name: 'Add a point' }).click();
  await clickPlan(page, x - 12.4, strip);
  await expect(auto).toHaveCount(0);
  await expect(mold).toHaveCount(2);
  await pressAt(page, x + 11.6, strip, 'right');
  await menu.getByRole('menuitem', { name: 'Add a point here' }).click();
  await expect(mold).toHaveCount(3);
  await clickPlan(page, x - 4, strip);
  await expect(props.getByLabel('Length')).toHaveValue('24"');
  await page.keyboard.press('Delete');
  await expect(mold).toHaveCount(2);
  await expect(auto).toHaveCount(0);

  // In Elevations too, where a right-click has the same menu.
  await openView(page, 'Elevations');
  for (const wall of await page.locator('[data-act=wall]').all()) {
    await wall.click();
    if (await mold.count()) break;
  }
  await expect(mold).toHaveCount(2);
  await mold.first().locator('.b').click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Add a point here' }).click();
  await expect(mold).toHaveCount(3);
  await mold.first().locator('.b').click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Delete the whole molding' }).click();
  await expect(mold).toHaveCount(0);

  // The switch brings everything back, as one molding.
  await openView(page, 'Plan');
  await expect(auto).toHaveCount(0);
  await props.getByLabel('Toe kick').uncheck();
  await props.getByLabel('Toe kick').check();
  await expect(auto).toHaveCount(1);
  expect((await saved(page))?.items).toHaveLength(3);
});

test('an automatic crown can be changed in Elevations and found in 3D', async ({ page }) => {
  const [x, y] = await drawnRoom(page);
  await placeAt(page, 'W3030', x, y + 6);
  await page.keyboard.press('Escape');
  const auto = page.locator('#svg .auto'),
    props = page.locator('#props'),
    length = props.getByLabel('Length');
  await props.getByLabel('Crown molding').check();
  await expect(auto).toHaveCount(1);

  await openView(page, 'Elevations');
  for (const wall of await page.locator('[data-act=wall]').all()) {
    await wall.click();
    if (await auto.count()) break;
  }
  await auto.locator('.b').click();
  await expect(length).toHaveValue('30"');
  await props.getByRole('button', { name: 'Resize by dragging' }).click();
  await dragBy(page, page.locator('#svg .vx[data-mz="l"]'), 6 * (await screenInch(page)), 0);
  await expect(length).toHaveValue('24"');
  await expect(auto).toHaveCount(0);
  await expect(page.locator('#svg .mold')).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(auto).toHaveCount(1);
  await page.keyboard.press('Escape');

  await openView(page, '3D');
  const box = await page.locator('#gl canvas').boundingBox();
  if (!box) throw new Error('No 3D view');
  const found = props.getByRole('heading', { name: 'CM' });
  for (let k = 0; k < 80 && !(await found.isVisible()); k++)
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * (0.1 + k * 0.01));
  await expect(found).toBeVisible();
  await page.keyboard.press('Delete');
  await openView(page, 'Price list');
  await expect(page.locator('.sheet').first()).not.toContainText('Crown');
});

test('an upright molding gets another length in Elevations', async ({ page }) => {
  await page.getByRole('tab', { name: 'Items' }).click();
  await placeAt(page, 'SM8', 119, 14);
  const length = page.locator('#props').getByLabel('Length');
  await expect(length).toHaveValue('30"');
  await page.getByRole('button', { name: 'Resize by dragging' }).click();
  const top = page.locator('#svg .vx[data-mz="t"]');
  await expect(top).toHaveCount(1);
  const wall = await page
    .locator('#svg')
    .evaluate((svg) => (svg as unknown as SVGSVGElement).getScreenCTM()?.a ?? 0);
  await dragBy(page, top, 0, 9 * wall);
  await expect(length).toHaveValue('21"');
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
  await page.getByRole('button', { name: 'Design file' }).click();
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

/** Loads invented prices for one door style through the Catalog tab. */
async function loadPrices(page: Page, style: string, prices: Record<string, number>) {
  await openView(page, 'Catalog');
  await page.getByRole('button', { name: 'Load prices' }).click();
  const lines = Object.entries(prices).map(([code, price]) => `${code}\t${price.toFixed(2)}`);
  await page.locator('#imptext').fill(['Code\tPrice', ...lines].join('\n'));
  await page.locator('[data-imp=style]').selectOption(style);
  await page.getByRole('button', { name: 'Update prices' }).click();
}

test('an old project costs the same as before cabinets had their own style', async ({ page }) => {
  // Prices that give every cabinet of the sample kitchen its own share of the total.
  const codes = [
    ...['LSB36', 'B18', 'DB18-3', 'SB36', 'B15', 'DB30-3', 'DCW2430', 'W3030', 'W3630'],
    ...['W361224', 'W1530', 'TK8', 'CM'],
  ];
  const prices = (base: number) =>
    Object.fromEntries(codes.map((code, k) => [code, base + 7 * k * k + 0.35 * k]));
  await loadPrices(page, 'SE', prices(200));
  await loadPrices(page, 'SW', prices(100));
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
      string,
      { v: number; opts: { crown: boolean }; price: { markup: number; tax: number } }
    >;
    for (const project of Object.values(all)) {
      project.v = 4;
      project.opts.crown = true;
      project.price.markup = 12.5;
      project.price.tax = 8;
    }
    localStorage.setItem('kd.projects', JSON.stringify(all));
  });
  await page.reload();
  await openView(page, 'Price list');
  await expect(page.locator('.tot tr.g .num')).toHaveText('$14,247.21');
});

test('an island gets its own door style, price, molding and colour', async ({ page }) => {
  const codes = ['DB30-3', 'B18', 'FBM8'];
  await loadPrices(page, 'SE', Object.fromEntries(codes.map((code) => [code, 300])));
  await loadPrices(page, 'SW', Object.fromEntries(codes.map((code) => [code, 200])));
  await openView(page, 'Plan');
  await expect(page.locator('#svg .tone')).toHaveCount(0);

  // First one cabinet, then the whole island with one click.
  const props = page.locator('#props');
  await clickPlan(page, 75, 80);
  await expect(props.getByLabel('Cabinet color').locator('option:checked')).toHaveText(
    'Same as kitchen',
  );
  await props.getByLabel('Cabinet color').selectOption('SW');
  await expect(page.locator('#svg .tone').first()).toBeVisible();
  const sheet = page.locator('.sheet').first();
  const row = (code: string) => sheet.getByRole('row').filter({ hasText: code });
  await openView(page, 'Price list');
  await expect(row('DB30-3')).toHaveCount(2);
  await openView(page, 'Plan');
  await props.getByRole('button', { name: 'Use this color for all 2' }).click();
  await expect(props.getByRole('button', { name: 'Use this cabinet color' })).toHaveCount(0);

  // A molding on the island takes over its style.
  await page.getByRole('tab', { name: 'Items' }).click();
  await placeAt(page, 'FBM8', 90, 72);
  await expect(props.getByLabel('Length', { exact: true })).toHaveValue('60"');
  await expect(props.getByLabel('Cabinet color').locator('option:checked')).toHaveText(
    'Same as its cabinets',
  );

  await openView(page, 'Price list');
  await expect(row('DB30-3')).toHaveCount(1);
  for (const [code, style, price] of [
    ['DB30-3', 'Shaker White (SW)', '$200.00'],
    ['FBM8', 'Shaker White (SW)', '$200.00'],
    ['B18', 'Shaker Evergreen (SE)', '$300.00'],
  ] as const) {
    await expect(row(code).locator('td').nth(3)).toHaveText(style);
    await expect(row(code).locator('td').nth(7)).toHaveText(price);
  }
  await expect(page.locator('#main')).toContainText(
    'Cabinet color: Shaker Evergreen (SE), Shaker White (SW)',
  );
  // Toe kick is ordered in both colours.
  await expect(row('TK8')).toHaveCount(2);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download for Excel' }).click();
  const csv = await readFile(await (await download).path(), 'utf8');
  expect(csv).toContain('Code,Description,Cabinet color,Width');
  expect(csv).toMatch(/DB30-3,"[^"]*",Shaker White \(SW\),30/);

  // The printed quote shows the same.
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Print quote / PDF' }).click();
  await expect(page.locator('#print')).toContainText('Shaker White (SW)');
  await expect(page.locator('#print .tone').first()).toBeAttached();

  await openView(page, '3D');
  await expect(page.locator('#gl canvas')).toBeVisible();
  await page.reload();
  await openView(page, 'Price list');
  await expect(row('DB30-3').locator('td').nth(3)).toHaveText('Shaker White (SW)');

  // Changing the kitchen leaves the island as it is.
  await openView(page, 'Plan');
  await page.getByRole('button', { name: 'Shaker Dove (SD)' }).click();
  await openView(page, 'Price list');
  await expect(row('B18').locator('td').nth(3)).toHaveText('Shaker Dove (SD)');
  await expect(row('DB30-3').locator('td').nth(3)).toHaveText('Shaker White (SW)');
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
  test.slow(); // GitHub's computers have no graphics card.
  // Without the downloads the render still has to work, with plain light and no noise filter.
  await drawAngledRoom(page);
  await placeCabinet(page, 'B24');
  await page.getByRole('button', { name: 'Add window' }).click();
  await clickPlan(page, 40, 1);
  await page.getByRole('button', { name: 'Render', exact: true }).click();
  // Shown once the whole scene is built. Preparing the graphics card after that can take a minute.
  await expect(page.locator('#pts')).toContainText(/Setting up the lights|Calculating light/, {
    timeout: 60_000,
  });
});

/** Width, height and the lightest and darkest of a grid of points in a saved picture. */
async function look(page: Page, png: Buffer) {
  return page.evaluate(
    async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 16;
      const g = canvas.getContext('2d');
      if (!g) throw new Error('no canvas');
      g.drawImage(img, 0, 0, 16, 16);
      const d = [...g.getImageData(0, 0, 16, 16).data].filter((_, i) => i % 4 === 1);
      return { w: img.width, h: img.height, light: Math.max(...d), dark: Math.min(...d) };
    },
    `data:image/png;base64,${png.toString('base64')}`,
  );
}

for (const engine of ['the engine of this computer', 'no WebGPU']) {
  test(`a photo is finished and saved, with ${engine}`, async ({ page }) => {
    test.setTimeout(PHOTO_TIME * 1.2);
    await smallPhotos(page);
    if (engine === 'no WebGPU')
      await page.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined });
      });
    await page.reload();
    await openView(page, 'Price list');
    const prices = await page.locator('#main').innerText();
    const saved = () => page.evaluate(() => localStorage.getItem('kd.projects'));
    await openView(page, 'Plan');
    const before = await saved();

    await page.getByRole('button', { name: 'Render', exact: true }).click();
    await expect(page.locator('#pts')).toContainText('Done', { timeout: PHOTO_TIME });
    const download = page.waitForEvent('download');
    await page.locator('#modal').getByRole('button', { name: 'Download picture' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('Sample kitchen-render.png');
    const photo = await look(page, await readFile(await file.path()));
    expect([photo.w, photo.h]).toEqual([320, 180]);
    expect(photo.light).toBeGreaterThan(120);
    expect(photo.light - photo.dark).toBeGreaterThan(60);

    // The bowl, the plants and the lamps are only in the picture.
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    expect(await saved()).toBe(before);
    await openView(page, 'Price list');
    expect(await page.locator('#main').innerText()).toBe(prices);
  });
}

/** How many points of a picture are pink, a colour that no kitchen has by itself. */
async function pink(page: Page, png: Buffer) {
  return page.evaluate(
    async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [img.width, img.height];
      const g = canvas.getContext('2d');
      if (!g) throw new Error('no canvas');
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, img.width, img.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        const [r = 0, green = 0, b = 0] = d.subarray(i, i + 3);
        if (Math.min(r, b) > green + 70) n += 1;
      }
      return n;
    },
    `data:image/png;base64,${png.toString('base64')}`,
  );
}

test('walls that the user drew do not hide the kitchen in the overview', async ({ page }) => {
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.locator('#svg').hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  await pickShape(page, 'Box', '150', '125');
  await clickPlan(page, 300, 70);
  await expect.poll(async () => (await roomOf(page)).walls.length).toBe(4);
  await page.keyboard.press('Escape');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete this room' }).click();
  const [back] = (await roomOf(page)).walls.toSorted((a, b) => a.ay + a.by - b.ay - b.by);
  if (!back) throw new Error('The new room has no walls.');
  await placeAt(page, 'B24', (back.ax + back.bx) / 2, back.ay + 15);
  await page.keyboard.press('Escape');
  await openView(page, '3D');
  await expect(page.locator('#gl canvas')).toBeVisible();
  // The middle of the picture is the kitchen: a click there or near it finds the cabinet.
  const box = await page.locator('#gl canvas').boundingBox();
  if (!box) throw new Error('No 3D view');
  const found = page.locator('#props').getByText('B24').first();
  for (let k = 0; k < 60 && !(await found.isVisible()); k++)
    await page.mouse.click(
      box.x + box.width * (0.3 + (k % 10) * 0.045),
      box.y + box.height * (0.3 + Math.floor(k / 10) * 0.07),
    );
  await expect(found).toBeVisible();
});

test('a window in walls that the user drew also gets a picture outside', async ({ page }) => {
  await smallPhotos(page, 'mine');
  await page.reload();
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.locator('#svg').hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  await pickShape(page, 'Box', '150', '125');
  await clickPlan(page, 300, 70);
  await expect.poll(async () => (await roomOf(page)).walls.length).toBe(4);
  await page.keyboard.press('Escape');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete this room' }).click();
  const [back] = (await roomOf(page)).walls.toSorted((a, b) => a.ay + a.by - b.ay - b.by);
  if (!back) throw new Error('The new room has no walls.');
  await page.getByRole('button', { name: 'Add window' }).click();
  await clickPlan(page, (back.ax + back.bx) / 2, (back.ay + back.by) / 2 + 3);
  await page.keyboard.press('Escape');

  // The button at the top finds the window by itself.
  const picture = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [600, 400];
    const g = canvas.getContext('2d');
    if (!g) throw new Error('no canvas');
    g.fillStyle = '#e020e0';
    g.fillRect(0, 0, 600, 400);
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  });
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#ribbon').getByRole('button', { name: 'Picture outside' }).click();
  await (
    await chooser
  ).setFiles({
    name: 'my garden.png',
    mimeType: 'image/png',
    buffer: Buffer.from(picture, 'base64'),
  });
  await expect(page.getByRole('img', { name: 'my garden' })).toBeVisible();
  await expect(page.locator('#props').getByRole('button', { name: 'Replace' })).toBeVisible();
  await placeAt(page, 'B24', (back.ax + back.bx) / 2 + 40, back.ay + 15);
  await openView(page, '3D');
  await page.getByRole('button', { name: 'Inside' }).click();
  await expect
    .poll(async () => pink(page, await page.locator('#gl canvas').screenshot()))
    .toBeGreaterThan(200);
});

test('a picture of the user stands outside the window, also from a file', async ({
  page,
  browser,
}) => {
  test.setTimeout(PHOTO_TIME * 1.5);
  await smallPhotos(page, 'mine');
  await page.reload();
  await newProject(page);
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.getByRole('button', { name: 'Add window' }).click();
  await clickPlan(page, 50, 1);
  await placeAt(page, 'B24', 100, 5);
  await page.keyboard.press('Escape');
  await clickPlan(page, 50, -2);
  const picture = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [600, 400];
    const g = canvas.getContext('2d');
    if (!g) throw new Error('no canvas');
    g.fillStyle = '#e020e0';
    g.fillRect(0, 0, 600, 400);
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose picture' }).click();
  await (
    await chooser
  ).setFiles({
    name: 'my garden.png',
    mimeType: 'image/png',
    buffer: Buffer.from(picture, 'base64'),
  });
  const preview = page.getByRole('img', { name: 'my garden' });
  await expect(preview).toBeVisible();
  const chosen = () =>
    page.evaluate(() => {
      const all = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
        string,
        { opts: { outside?: object }; items: { type: string; out?: object }[] }
      >;
      const project = all[JSON.parse(localStorage.getItem('kd.last') ?? '""') as string];
      return {
        all: project?.opts.outside,
        one: project?.items.find(({ type }) => type === 'window')?.out,
      };
    });
  const first = { pic: expect.stringMatching(/^u:\w+$/) as unknown, x: 0, y: 0, k: 1 };
  expect(await chosen()).toEqual({ all: first });

  // It can be moved, belong to this window alone, and all of that can be undone.
  await page.getByLabel('Picture: size').fill('1.5');
  await expect.poll(chosen).toEqual({ all: { ...first, k: 1.5 } });
  await page.getByLabel('Use picture for').selectOption('one');
  await expect.poll(chosen).toEqual({ all: { ...first, k: 1.5 }, one: { ...first, k: 1.5 } });
  await page.keyboard.press('Control+z');
  await expect.poll(chosen).toEqual({ all: { ...first, k: 1.5 } });

  await page.getByRole('tab', { name: 'Home' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save file' }).click();
  await page.getByRole('button', { name: 'Design file' }).click();
  const file = await (await download).path();
  const saved = JSON.parse(await readFile(file, 'utf8')) as {
    materials: { name: string }[];
    project: object;
  };
  expect(saved.materials.map((m) => m.name)).toEqual(['my garden']);
  expect(JSON.stringify(saved.project)).not.toContain('data:image');

  const inside = async (where: Page) => {
    await openView(where, '3D');
    await expect(where.locator('#gl canvas')).toBeVisible();
    await where.getByRole('button', { name: 'Inside' }).click();
  };
  const seen = async (where: Page) => pink(where, await where.locator('#gl canvas').screenshot());
  await inside(page);
  await expect.poll(() => seen(page)).toBeGreaterThan(200);
  await page.getByRole('button', { name: 'Render', exact: true }).click();
  await expect(page.locator('#pts')).toContainText('Done', { timeout: PHOTO_TIME });
  const photo = page.waitForEvent('download');
  await page.locator('#modal').getByRole('button', { name: 'Download picture' }).click();
  expect(await pink(page, await readFile(await (await photo).path()))).toBeGreaterThan(50);
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  await openView(page, 'Plan');
  await clickPlan(page, 50, -2);
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(preview).toHaveCount(0);
  expect(await chosen()).toEqual({});
  await inside(page);
  await expect.poll(() => seen(page)).toBe(0);

  // Another computer, which does not have the picture yet.
  const other = await browser.newContext();
  const there = await other.newPage();
  await servePhotos(there);
  await there.goto(page.url());
  const open = there.waitForEvent('filechooser');
  await there.getByRole('button', { name: 'Open file' }).click();
  await (await open).setFiles(file);
  await inside(there);
  await expect.poll(() => seen(there)).toBeGreaterThan(200);
  await other.close();
});

test('a photo can be stopped and started again', async ({ page }) => {
  test.setTimeout(PHOTO_TIME * 1.2);
  await smallPhotos(page);
  await page.reload();
  await page.getByRole('button', { name: 'Render', exact: true }).click();
  await expect(page.locator('#pts')).not.toBeEmpty();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('#pt')).toHaveCount(0);
  // The 3D view still answers.
  const canvas = page.locator('#gl canvas');
  const overview = await canvas.screenshot();
  await page.getByRole('button', { name: 'Inside' }).click();
  await expect(async () => {
    expect((await canvas.screenshot()).equals(overview)).toBe(false);
  }).toPass();

  await page.getByRole('button', { name: 'Render', exact: true }).click();
  // Another choice starts the photo anew.
  await page.getByLabel('Light', { exact: true }).selectOption('night');
  await expect(page.locator('#pts')).toContainText('Done', { timeout: PHOTO_TIME });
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

test('pressing the mouse wheel twice in 3D goes back to the overview', async ({ page }) => {
  test.slow(); // GitHub's computers have no graphics card.
  await openView(page, '3D');
  await expect(page.locator('#gl canvas')).toBeVisible();
  const save = page.locator('#main').getByRole('button', { name: 'Save this view' });
  await save.click();
  await page.getByRole('button', { name: 'Inside' }).click();
  await save.click();
  await page.locator('#gl canvas').hover();
  await pressWheel(page, 2);
  await save.click();
  const [overview, inside, last] = await savedViews(page);
  expect(inside?.pos).not.toEqual(overview?.pos);
  expect(last?.pos).toEqual(overview?.pos);
  expect(last?.target).toEqual(overview?.target);

  // The elevations always fill the window, so there it changes nothing.
  await openView(page, 'Elevations');
  await page.locator('#svg').hover();
  await pressWheel(page, 2);
  await expect(page.locator('#svg[data-k=elev]')).toBeVisible();
});

test('a narrow walkway gives a warning until the island is moved away', async ({ page }) => {
  await newProject(page);
  await page.getByLabel('Depth', { exact: true }).fill('180');
  await page.getByLabel('Depth', { exact: true }).press('Enter');
  await placeAt(page, 'B24', 72, 12);
  await placeAt(page, 'B24', 72, 80);
  await page.getByLabel('Back to wall').fill('55.5');
  await page.getByLabel('Back to wall').press('Enter');
  const warnings = page.locator('#props .clr');
  // The island is selected and shows its own warning; the plan marks the place, not in red.
  const text = 'Only 31 1/2" between B24 (1) and the island. You set 36" as the least.';
  await expect(warnings).toHaveText(text);
  await expect(page.locator('#svg .cw')).toHaveText('31 1/2"');
  await expect(page.locator('#svg .bad')).toHaveCount(0);

  await clickPlan(page, 20, 140);
  await expect(page.locator('#svg .sel')).toHaveCount(0);
  await warnings.click();
  await expect(page.locator('#svg .sel')).toHaveCount(1);
  await expect(page.getByLabel('Back to wall')).toHaveValue('0"');

  await page.evaluate(() => {
    window.print = () => undefined;
    window.confirm = () => true;
  });
  await page.getByRole('button', { name: 'Print or PDF' }).click();
  await expect(page.locator('#print svg').first()).toBeAttached();
  await expect(page.locator('#print .cw')).toHaveCount(0);

  // The user's own limit, then back.
  await page.getByRole('tab', { name: 'Annotations' }).click();
  await page.getByLabel('Walkway at least').fill('30');
  await page.getByLabel('Walkway at least').press('Enter');
  await expect(warnings).toHaveCount(0);
  await page.getByLabel('Walkway at least').fill('36');
  await page.getByLabel('Walkway at least').press('Enter');
  await expect(warnings).toHaveCount(1);
  await page.getByLabel('Show warnings').uncheck();
  await expect(page.locator('#svg .cw')).toHaveCount(0);
  await page.getByLabel('Show warnings').check();
  await expect(page.locator('#svg .cw')).toHaveCount(1);

  await dragPlan(page, [72, 67.5], [72, 82]);
  await expect(warnings).toHaveCount(0);
  await expect(page.locator('#svg .cw')).toHaveCount(0);
});

type Prices = Record<string, number | Record<string, number>>;

/** Replaces all catalog prices with these, so that the owner's private prices play no part. */
async function setPrices(page: Page, prices: Prices) {
  await page.evaluate((all) => {
    const catalogs = JSON.parse(localStorage.getItem('kd.catalogs') ?? '[]') as {
      items: Record<string, unknown>[];
    }[];
    for (const item of catalogs.flatMap((catalog) => catalog.items)) {
      const price = all[item.code as string];
      delete item.prices;
      delete item.asm;
      item.price = typeof price === 'number' ? price : null;
      if (typeof price === 'object') item.prices = price;
    }
    localStorage.setItem('kd.catalogs', JSON.stringify(catalogs));
  }, prices);
  await page.reload();
}

async function setNumber(page: Page, label: string, value: string) {
  await page.getByLabel(label).fill(value);
  await page.getByLabel(label).press('Enter');
}

/** A small kitchen with every kind of price in it: list, override, markup, tax and extras. */
async function pricedKitchen(page: Page) {
  await newProject(page);
  await setPrices(page, {
    B24: { SW: 1111, SD: 1222, SG: 1333.33 },
    B18: { SW: 911, SD: 922, SG: 933, SE: 944 },
    ROT24: 77.77,
    TK8: 13.13,
    CM: 41.41,
  });
  await placeAt(page, 'B24', 30, 12);
  await placeAt(page, 'ROT24', 30, 12);
  await clickPlan(page, 30, 6);
  await page.locator('[data-iset=note]').fill('Remove the back');
  await page.locator('[data-iset=note]').press('Enter');
  await placeAt(page, 'B18', 70, 12);
  await page.getByLabel('hinge').selectOption('R');
  await placeAt(page, 'B18', 110, 12);
  await page.locator('[data-iset=price]').fill('654.32');
  await page.locator('[data-iset=price]').press('Enter');
  await openView(page, 'Price list');
  await setNumber(page, 'Markup %', '37');
  await setNumber(page, 'Tax %', '8.25');
  await setNumber(page, 'Counter $/sq ft', '59');
  await setNumber(page, 'Backsplash tile $/sq ft', '23');
  await setNumber(page, 'Delivery $', '321');
  await setNumber(page, 'Installation $', '876');
}

test('the order list has everything to install and no price', async ({ page }) => {
  await pricedKitchen(page);
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  const amounts = await page
    .locator('.sheet .num')
    .evaluateAll((all) => all.map((c) => c.textContent.trim()).filter((t) => t.startsWith('$')));
  expect(amounts.length).toBeGreaterThan(8);

  await page.getByRole('button', { name: 'Print order list' }).click();
  const paper = page.locator('#print');
  const row = (code: string, n = 0) => paper.locator('tr').filter({ hasText: code }).nth(n);
  await expect(row('B24').locator('td')).toHaveText([
    '1',
    'B24',
    'Base cabinet',
    '24" × 34 1/2" × 24"',
    '1',
    '',
    '1 × ROT24',
    'Remove the back',
  ]);
  await expect(row('B18', 0).locator('td').nth(5)).toHaveText('Right');
  await expect(row('B18', 1).locator('td').nth(5)).toHaveText('Left');
  await expect(row('TK8').locator('td')).toHaveText([
    '',
    'TK8',
    'Toe kick 8 ft',
    '8 ft pieces',
    '1',
  ]);
  await expect(paper).toContainText('Shaker White (SW)');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Order list for Excel' }).click();
  const sheet = await readFile(await (await download).path(), 'utf8');
  expect(sheet).toContain('1,B24,Base cabinet,24,34.5,24,1,,1 × ROT24,Remove the back');
  expect(sheet).toContain(',TK8,Toe kick 8 ft,,,,1,,,8 ft pieces');

  for (const text of [await paper.innerHTML(), sheet]) {
    expect(text).not.toMatch(/\$|price|total|markup|cost|tax/i);
    for (const amount of [...amounts, '$654.32', '$1111', '$911', '$321', '$876']) {
      const digits = amount.replace(/[$,]/g, '');
      expect(text).not.toContain(digits);
      expect(text).not.toContain(digits.replace(/\.00$/, ''));
    }
  }
});

test('each compared total is the quote total after switching to that style', async ({ page }) => {
  await pricedKitchen(page);
  const quote = page.locator('.tot tr.g .num');
  const style = (name: string) => page.locator('.cmp tr').filter({ hasText: name });
  await expect(page.locator('.cmp tr')).toHaveCount(4);
  await expect(style('Shaker White')).toContainText('In use');

  const seen = new Set<string>();
  for (const name of ['Shaker Dove', 'Shaker Grain', 'Shaker White']) {
    const total = await style(name).locator('.num').innerText();
    expect(total).toMatch(/^\$[\d,]+\.\d\d$/);
    seen.add(total);
    await style(name).getByRole('button').click();
    await expect(style(name)).toContainText('In use');
    await expect(quote).toHaveText(total);
  }
  expect(seen.size).toBe(3);

  // B24 has no Evergreen price: say so instead of a total that is too low.
  await expect(style('Shaker Evergreen').locator('.num')).toHaveText('1 item has no price: B24');
  await style('Shaker Evergreen').getByRole('button').click();
  await expect(page.locator('#main .warn')).toContainText('The total is incomplete');
  await page.keyboard.press('Control+z');
  await expect(style('Shaker White')).toContainText('In use');
});

/** The priced kitchen with one of its two B18 cabinets, and a molding on it, in Shaker Dove. */
async function twoToneKitchen(page: Page) {
  await pricedKitchen(page);
  await openView(page, 'Plan');
  // Three wall cabinets in one row, with a crown along all of them.
  for (const x of [30, 60, 90]) await placeAt(page, 'W3030', x, 6);
  await page.getByRole('tab', { name: 'Items' }).click();
  await page.locator('#ribbon').getByRole('button', { name: 'Crown' }).click();
  await expect(page.locator('#svg .mold')).toHaveCount(1);
  await clickPlan(page, 60, 6);
  await page.locator('#props').getByLabel('Cabinet color').selectOption('SD');
  await expect(page.locator('#svg .mold')).toHaveCount(3);
  await clickPlan(page, 70, 18);
  await page.locator('#props').getByLabel('Cabinet color').selectOption('SD');
  await openView(page, 'Price list');
}

test('the order list shows the door style of every cabinet, without prices', async ({ page }) => {
  await twoToneKitchen(page);
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await page.getByRole('button', { name: 'Print order list' }).click();
  const paper = page.locator('#print');
  const styles = (code: string) =>
    paper
      .locator('tr')
      .filter({ has: page.locator('b', { hasText: new RegExp(`^${code}$`) }) })
      .locator('td:nth-child(4)');
  const [white, dove] = ['Shaker White (SW)', 'Shaker Dove (SD)'];
  await expect(styles('W3030')).toHaveText([white, dove]);
  await expect(styles('B18')).toHaveText([dove, white]);
  await expect(styles('CM')).toHaveText([white, dove]);
  await expect(styles('TK8')).toHaveText([white, dove]);
  // Nobody sees a roll-out tray, so its style does not matter.
  await expect(styles('ROT24')).toHaveText(['']);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Order list for Excel' }).click();
  const sheet = await readFile(await (await download).path(), 'utf8');
  expect(sheet).toContain('No,Code,Description,Cabinet color,Width');
  expect(sheet).toContain('B18,Base cabinet,Shaker Dove (SD),18,34.5,24,1,Right');
  expect(sheet).toContain(',CM,"Crown molding, cove 3-3/4"" x 8 ft",Shaker Dove (SD),,,,1');
  for (const text of [await paper.innerHTML(), sheet])
    expect(text).not.toMatch(/\$|price|total|markup|cost|tax|654\.32|1111|911|922|41\.41|13\.13/i);
});

test('compared totals keep the cabinets that have their own door style', async ({ page }) => {
  await twoToneKitchen(page);
  await openView(page, 'Catalog');
  await page.getByRole('button', { name: 'Load prices' }).click();
  await page.locator('#imptext').fill('Code\tPrice\nW3030\t100.10\nB24\t1444.44');
  await page.locator('[data-imp=style]').selectOption('SE');
  await page.getByRole('button', { name: 'Update prices' }).click();
  await openView(page, 'Catalog');
  await page.getByRole('button', { name: 'Load prices' }).click();
  await page.locator('#imptext').fill('Code\tPrice\nW3030\t205.05');
  await page.locator('[data-imp=style]').selectOption('SD');
  await page.getByRole('button', { name: 'Update prices' }).click();
  await openView(page, 'Price list');

  const style = (name: string) => page.locator('.cmp tr').filter({ hasText: name });
  const doorOf = (code: string) =>
    page
      .locator('.sheet')
      .first()
      .getByRole('row')
      .filter({ hasText: code })
      .locator('td:nth-child(4)');
  await expect(page.locator('#main')).toContainText('Cabinets with their own color keep it.');
  const seen = new Set<string>();
  for (const name of ['Shaker Evergreen', 'Shaker Dove']) {
    const total = await style(name).locator('.num').innerText();
    expect(total).toMatch(/^\$[\d,]+\.\d\d$/);
    seen.add(total);
    await style(name).getByRole('button').click();
    await expect(style(name)).toContainText('In use');
    await expect(page.locator('.tot tr.g .num')).toHaveText(total);
    if (name === 'Shaker Evergreen')
      await expect(doorOf('W3030')).toHaveText(['Shaker Evergreen (SE)', 'Shaker Dove (SD)']);
  }
  expect(seen.size).toBe(2);
  // In Dove everything is the same again: one row, one crown.
  await openView(page, 'Plan');
  await expect(page.locator('#svg .mold')).toHaveCount(1);
});

test('a tray in a cabinet and one added to the price list are ordered on one row', async ({
  page,
}) => {
  await pricedKitchen(page);
  await openView(page, 'Plan');
  await page.getByPlaceholder('Search code').fill('ROT24');
  await page.locator('.card[data-code="ROT24"]').click();
  await page.getByRole('button', { name: 'Only add to the price list' }).click();
  await openView(page, 'Price list');
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await page.getByRole('button', { name: 'Print order list' }).click();
  const parts = page.locator('#print table').nth(1).locator('tr').filter({ hasText: 'ROT24' });
  await expect(parts).toHaveCount(1);
  await expect(parts.locator('td')).toHaveText([
    '1',
    'ROT24',
    'Roll out tray for 24" cabinet',
    '',
    '2',
  ]);
});

test.describe('New from a plan', () => {
  const readPlan = async (page: Page, notes = false) => {
    await page.getByRole('button', { name: 'New from a plan' }).click();
    await choosePlan(page);
    await expect(page.getByAltText('Page 2')).toBeVisible();
    if (notes) await page.getByLabel(/Also copy the writing on the other pages/).check();
    await page.getByRole('button', { name: 'Read the plan' }).click();
  };
  /** The first page is the plan, the second one has a note. */
  const answerBoth = (page: Page, plan: unknown = MARKS) => {
    let n = 0;
    return page.route(SERVICE, (route) => sendAnswer(route, n++ % 2 ? NOTE : plan));
  };
  const row = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`);

  test('a plan is read, corrected and made into a new project', async ({ page }) => {
    const sent: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes(':11434/')) sent.push(request.postData() ?? '');
    });
    await answerBoth(page);
    await readPlan(page, true);
    await expect(page.getByRole('heading', { name: 'Check what was read' })).toBeVisible();

    // One request for each page, with its picture and without the name of the file.
    expect(sent).toHaveLength(2);
    for (const body of sent) {
      const { messages } = JSON.parse(body) as { messages: { images: string[] }[] };
      expect(messages[0]?.images).toHaveLength(1);
      expect(body).not.toContain('plan.pdf');
    }

    // Nothing is made while an answer is missing, and every guess is in sight.
    const create = page.getByRole('button', { name: 'Create the layout' });
    await expect(create).toBeDisabled();
    await expect(page.getByText(/takes every room as a rectangle/)).toBeVisible();
    await expect(row(page, 'wall:3')).toContainText('The other walls make it 132".');
    const b31 = page.locator('[data-ref^="item:"]', { hasText: 'B31 is not in the catalog' });
    await expect(b31).toContainText('The nearest is B30');
    await page.getByRole('button', { name: 'Use 32"' }).click();
    await expect(create).toBeEnabled();

    await b31.getByLabel('Code').fill('b33');
    await page.keyboard.press('Enter');
    await expect(page.getByText('not in the catalog')).toHaveCount(0);
    await row(page, 'wall:0').getByLabel('Length').fill(`13' 6"`);
    await page.keyboard.press('Enter');
    await expect(row(page, 'wall:0').getByLabel('Length')).toHaveValue('162"');
    await page.getByRole('tab', { name: 'New layout' }).click();
    await expect(page.getByRole('img', { name: 'The new layout' })).toContainText('B33');

    await create.click();
    await expect(page.getByText(/not checked yet/)).toBeVisible();
    await page.getByRole('button', { name: 'Create anyway' }).click();

    await expect(planItems(page)).toHaveCount(9);
    await expect(page.locator('#svg .bad')).toHaveCount(0);
    await expect(page.locator('#svg')).toContainText('Gas line stays where it is');
    await expect(page.locator('#svg')).toContainText('Not checked:');
    const saved = await page.evaluate(() => localStorage.getItem('kd.projects'));
    const projects = Object.values(
      JSON.parse(saved ?? '{}') as Record<string, { name: string; room: { w: number } }>,
    );
    expect(projects.map((p) => p.room.w)).toContain(162);
    expect(projects.some((p) => p.name === 'Sample kitchen')).toBe(true);
  });

  test('only the page with the plan is read, and the user can choose another', async ({ page }) => {
    const sent: string[] = [];
    const asked: string[][] = [];
    let answer: () => void = () => undefined;
    await page.route(SERVICE, async (route) => {
      const { messages, format } = route.request().postDataJSON() as {
        messages: { images: string[] }[];
        format: { required: string[] };
      };
      asked.push(format.required);
      sent.push(messages[0]?.images[0] ?? '');
      await new Promise<void>((ok) => {
        answer = ok;
      });
      await sendAnswer(route, { room: MARKS.room, boxes: MARKS.boxes });
    });
    await page.getByRole('button', { name: 'New from a plan' }).click();
    await choosePlan(page, {
      name: 'plan.pdf',
      mimeType: 'application/pdf',
      buffer: planPdf(true),
    });
    // The second page has the cabinet codes.
    const [first, second] = [0, 1].map((n) => page.locator('.plshots figure').nth(n));
    if (!first || !second) throw new Error('no pages');
    await expect(second.getByRole('button', { name: 'This is the plan' })).toBeVisible();
    await expect(first.getByRole('button', { name: 'Use as the plan' })).toBeVisible();
    await expect(page.getByRole('dialog')).not.toContainText('there are 2 pages');

    const read = page.getByRole('button', { name: 'Read the plan' });
    await read.click();
    await expect(page.locator('#plstep')).toContainText('%');
    await expect.poll(() => sent.length).toBe(1);
    answer();
    await expect(page.getByRole('heading', { name: 'Check what was read' })).toBeVisible();
    await expect(page.getByAltText('Page 2 of your plan')).toBeVisible();
    expect(sent).toHaveLength(1);
    // The codes and sizes come from the PDF itself, so only the boxes are asked for.
    expect(asked[0]).toEqual(['room', 'boxes']);
    for (const code of ['B24', 'SB36', 'LSB36', 'RANGE 30', 'B31'])
      await expect(page.locator('.pllist .pluse', { hasText: code }).first()).toBeVisible();
    await expect(row(page, 'wall:0').getByLabel('Length')).toHaveValue('156"');

    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await first.getByRole('button', { name: 'Use as the plan' }).click();
    await expect(first.getByRole('button', { name: 'This is the plan' })).toBeVisible();
    await read.click();
    await expect.poll(() => sent.length).toBe(2);
    answer();
    await expect(page.getByAltText('Page 1 of your plan')).toBeVisible();
    expect(sent[1]).not.toBe(sent[0]);
    expect(asked[1]).toEqual(['room', 'texts', 'boxes']);
  });

  test('a plan from a design program is copied exactly, without the AI', async ({ page }) => {
    let asked = 0;
    await page.route(SERVICE, (route) => {
      asked++;
      return route.abort();
    });
    await page.getByRole('button', { name: 'New from a plan' }).click();
    await choosePlan(page, {
      name: 'plan.pdf',
      mimeType: 'application/pdf',
      buffer: linesPdf(),
    });
    await expect(page.getByText('This page is read exactly, in a second')).toBeVisible();
    await page.getByRole('button', { name: 'Read the plan' }).click();
    await expect(page.getByText('Copied from the lines of the plan')).toBeVisible();
    await expect(page.getByRole('img', { name: 'The new layout' })).toContainText('LSB36');
    await expect(page.getByText('It does not fit here')).toHaveCount(0);

    await row(page, 'ceiling').getByLabel('Ceiling height').fill("9'");
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Create the layout' }).click();
    await page.getByRole('button', { name: 'Create anyway' }).click();
    await expect(planItems(page)).toHaveCount(8);
    await expect(page.locator('#svg .bad')).toHaveCount(0);
    expect(asked).toBe(0);

    // The cabinets stand at the walls as they are drawn.
    const made = await page.evaluate(() => {
      interface Item {
        code: string;
        x: number;
        y: number;
        rot: number;
        d: number;
      }
      interface Wall {
        ax: number;
        ay: number;
        bx: number;
      }
      interface Project {
        room: { h: number; free: unknown };
        walls: Wall[];
        items: Item[];
      }
      const all = Object.values(
        JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<string, Project>,
      );
      const p = all.find((q) => q.walls.length);
      const item = (code: string) => p?.items.find((i) => i.code === code);
      return {
        room: p?.room,
        wall: p?.walls.find((w) => w.bx - w.ax > 100),
        count: p?.walls.length,
        b24: item('B24'),
      };
    });
    expect(made.count).toBe(4);
    expect(made.room).toMatchObject({ h: 108 });
    expect(made.room?.free).toBeTruthy();
    expect((made.b24?.x ?? 0) - (made.wall?.ax ?? 0)).toBeCloseTo(12, 1);
    expect((made.b24?.y ?? 0) - (made.wall?.ay ?? 0)).toBeCloseTo(14.25, 1);
  });

  test('closing the window by mistake does not lose a reading', async ({ page }) => {
    await answerBoth(page);
    await readPlan(page);
    await page.getByRole('button', { name: 'Use 32"' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Project name')).toHaveValue('Sample kitchen');
    await page.getByRole('button', { name: 'Projects' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'New from a plan' }).click();
    await expect(page.getByRole('button', { name: 'Create the layout' })).toBeEnabled();
  });

  test('asks for one known size when the plan has none', async ({ page }) => {
    await answerBoth(page, { room: MARKS.room, texts: [], boxes: [] });
    await readPlan(page);
    await expect(page.getByText(/Type one length that you know/)).toBeVisible();
    await row(page, 'wall:0').getByLabel('Length').fill(`13'`);
    await page.keyboard.press('Enter');
    await row(page, 'wall:1').getByRole('button', { name: 'Use 132"' }).click();
    await expect(page.getByRole('button', { name: 'Create the layout' })).toBeEnabled();
  });

  test.describe('errors', () => {
    test.use({
      expectedErrors: [
        'Failed to load resource: the server responded with a status of 404 (Not Found)',
        'Failed to load resource: net::ERR_CONNECTION_REFUSED',
      ],
    });
    test('says in plain words what went wrong', async ({ page }) => {
      let reply: 'off' | 'model' | 'empty' | 'nonsense' | 'long' = 'off';
      await page.route(SERVICE, async (route) => {
        if (reply === 'off') return route.abort('connectionrefused');
        if (reply === 'empty') return sendAnswer(route, NOTE);
        if (reply === 'nonsense') return sendAnswer(route, 'three rooms');
        if (reply === 'long') return sendAnswer(route, MARKS, 'length');
        return route.fulfill({
          status: 404,
          headers: { 'access-control-allow-origin': '*' },
          json: { error: 'model not found' },
        });
      });
      const send = page.getByRole('button', { name: 'Read the plan' });
      const problem = page.getByRole('alert');

      await page.getByRole('button', { name: 'New from a plan' }).click();
      await expect(send).toBeDisabled();
      await choosePlan(page, {
        name: 'plan.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('no'),
      });
      await expect(problem).toHaveText('plan.pdf could not be opened. The file may be damaged.');
      await choosePlan(page, {
        name: 'IMG_1.HEIC',
        mimeType: 'image/heic',
        buffer: Buffer.from('no'),
      });
      await expect(problem).toContainText('iPhone photo in a format this app cannot open');
      for (let k = 0; k < 10; k++) {
        await choosePlan(page);
        await expect(page.getByAltText(`Page ${String(2 * k + 2)}`, { exact: true })).toBeVisible();
      }
      await choosePlan(page);
      await expect(problem).toContainText('more than 20 pages');
      await page.getByRole('button', { name: 'Remove page 20' }).click();
      await expect(problem).toHaveCount(0);

      // No key and no cost anywhere: the reader is free.
      await expect(page.getByLabel('Key')).toHaveCount(0);
      await expect(page.getByRole('dialog')).toContainText('it costs nothing');
      for (const [name, text] of [
        ['off', 'The free reader is not running'],
        ['model', 'has no AI model yet'],
        ['empty', 'No room was found on these pages'],
        ['nonsense', 'was not usable'],
        ['long', 'too much on one page'],
      ] as const) {
        reply = name;
        await send.click();
        await expect(problem).toContainText(text);
      }
    });
  });

  test('opens a PDF while the window is minimized', async ({ page }) => {
    await page.getByRole('button', { name: 'New from a plan' }).click();
    // A window that is not on the screen gets no frames.
    await page.evaluate(() => {
      window.requestAnimationFrame = () => 0;
    });
    await choosePlan(page);
    await expect(page.getByAltText('Page 2')).toBeVisible();
  });

  test('takes photos that are dropped or pasted, and turns them', async ({ page }) => {
    await page.getByRole('button', { name: 'New from a plan' }).click();
    for (const type of ['drop', 'paste']) {
      await page.evaluate(
        async ([name, pdf]) => {
          const canvas = document.createElement('canvas');
          canvas.width = 300;
          canvas.height = 200;
          const blob = await new Promise<Blob | null>((ok) => {
            canvas.toBlob(ok);
          });
          const files = new DataTransfer();
          files.items.add(new File([blob ?? ''], 'photo.png', { type: 'image/png' }));
          files.items.add(new File([pdf ?? ''], 'plan.pdf', { type: 'application/pdf' }));
          document.body.dispatchEvent(
            name === 'drop'
              ? new DragEvent('drop', { dataTransfer: files, bubbles: true, cancelable: true })
              : new ClipboardEvent('paste', { clipboardData: files, bubbles: true }),
          );
        },
        [type, planPdf().toString('latin1')],
      );
      await expect(page.getByAltText(type === 'drop' ? 'Page 3' : 'Page 6')).toBeVisible();
    }
    await expect(page.getByRole('heading', { name: 'New from a plan' })).toBeVisible();
    const shape = () =>
      page
        .getByAltText('Page 1')
        .evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth));
    expect(await shape()).toBe(300);
    await page.getByRole('button', { name: 'Turn page 1' }).click();
    await expect.poll(shape).toBe(200);
  });
});

interface SavedView {
  name: string;
  pos: number[];
  target: number[];
  fov: number;
  quote: boolean;
}

const savedViews = (page: Page) =>
  page.evaluate(() => {
    const last = JSON.parse(localStorage.getItem('kd.last') ?? '""') as string;
    const all = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
      string,
      { views?: SavedView[] }
    >;
    return all[last]?.views ?? [];
  });

/** Counts prints instead of opening the print window. Yes to printing without all prices. */
const countPrints = (page: Page) =>
  page.evaluate(() => {
    document.body.dataset.prints = '0';
    window.confirm = () => true;
    window.print = () => {
      document.body.dataset.prints = String(Number(document.body.dataset.prints) + 1);
    };
  });

/** Prints the quote and returns the saved views on paper. Every picture must be complete by then. */
async function printQuote(page: Page) {
  const before = Number(await page.locator('body').getAttribute('data-prints'));
  await page.locator('[data-act="print"]').first().click();
  await expect(page.locator('body')).toHaveAttribute('data-prints', String(before + 1), {
    timeout: 40_000,
  });
  return page.locator('#print figure').evaluateAll((all) =>
    all.map((figure) => {
      const picture = figure.querySelector('img');
      return {
        name: figure.textContent,
        src: picture?.src ?? '',
        width: picture?.complete ? picture.naturalWidth : 0,
      };
    }),
  );
}

/** Two views of the sample kitchen: from outside and from inside the room. */
async function saveTwoViews(page: Page) {
  await openView(page, '3D');
  const main = page.locator('#main');
  await expect(page.locator('#gl canvas')).toBeVisible();
  await main.getByRole('button', { name: 'Save this view' }).click();
  await main.getByRole('button', { name: 'Inside' }).click();
  await main.getByRole('button', { name: 'Save this view' }).click();
  await expect(page.locator('.vw')).toHaveCount(2);
}

test('saved 3D views are kept with the project and bring the camera back', async ({ page }) => {
  test.slow(); // GitHub's computers have no graphics card.
  await saveTwoViews(page);
  const names = page.getByLabel('Name of the view');
  await expect(names.nth(0)).toHaveValue('View 1');
  await expect(page.locator('.vp img[src^="data:"]')).toHaveCount(2);
  // One click after typing both keeps the name and sets the tick.
  await names.nth(1).fill('From the door');
  await page.getByLabel('Show in quote').nth(1).click();

  await page.reload();
  await openView(page, '3D');
  await expect(names.nth(1)).toHaveValue('From the door');
  await expect(page.getByLabel('Show in quote').nth(1)).not.toBeChecked();
  await expect(page.locator('.vp img[src^="data:"]')).toHaveCount(2);
  const [first, second] = await savedViews(page);
  expect(second?.pos).not.toEqual(first?.pos);

  // Saving again after going back shows where the camera is.
  const add = page.locator('#main').getByRole('button', { name: 'Save this view' });
  await page.getByRole('button', { name: 'Go to this view' }).nth(1).click();
  await add.click();
  await page.getByRole('button', { name: 'Go to this view' }).nth(0).click();
  await add.click();
  const [, , third, fourth] = await savedViews(page);
  for (const [saved, now] of [
    [second, third],
    [first, fourth],
  ]) {
    [...(saved?.pos ?? []), ...(saved?.target ?? []), saved?.fov ?? 0].forEach((value, n) => {
      expect([...(now?.pos ?? []), ...(now?.target ?? []), now?.fov][n]).toBeCloseTo(value, 1);
    });
  }

  await page.getByRole('button', { name: 'Update' }).nth(1).click();
  expect((await savedViews(page))[1]?.pos).toEqual(fourth?.pos);
  await page.locator('.vw').nth(3).getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('.vw')).toHaveCount(3);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.vw')).toHaveCount(4);

  await page.getByRole('button', { name: 'Projects' }).click();
  await page.locator('#modal').getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByLabel('Project name')).toHaveValue('Sample kitchen (copy)');
  await expect(page.locator('.vw')).toHaveCount(4);
});

test('the quote has new pictures of the ticked views', async ({ page }) => {
  test.slow(); // GitHub's computers have no graphics card.
  await saveTwoViews(page);
  await page.locator('#main').getByRole('button', { name: 'Overview' }).click();
  await page.locator('#main').getByRole('button', { name: 'Save this view' }).click();
  await page.getByLabel('Show in quote').nth(1).uncheck();
  await page.getByRole('tab', { name: 'Presentation' }).click();
  await countPrints(page);
  const canvas = page.locator('#gl canvas');
  const size = () => canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
  const before = await size();
  const old = await printQuote(page);
  expect(old.map(({ name, width }) => [name, width])).toEqual([
    ['View 1', 1600],
    ['View 3', 1600],
  ]);
  expect(await size()).toEqual(before);

  // After a reload the quote is printed from the plan, with 3D never opened and still loading.
  await page.route('**/view3d*.js', async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });
  await page.reload({ waitUntil: 'commit' });
  await expect(planItems(page)).toHaveCount(20);
  await page.locator('[data-act="style"][data-k="color"][data-v="SW"]').click();
  await page.getByRole('tab', { name: 'Presentation' }).click();
  await countPrints(page);
  const fresh = await printQuote(page);
  expect(fresh.map(({ name }) => name)).toEqual(['View 1', 'View 3']);
  // Compared here, because a failed comparison of the pictures would print them.
  expect(fresh[0]?.src === old[0]?.src).toBe(false);

  // 3D still opens with its usual first view, not with the camera of a picture.
  await openView(page, '3D');
  await page.locator('#main').getByRole('button', { name: 'Save this view' }).click();
  const views = await savedViews(page);
  expect(views[3]?.fov).toBe(views[0]?.fov);
  views[3]?.pos.forEach((value, n) => {
    expect(value).toBeCloseTo(views[0]?.pos[n] ?? 0, 1);
  });
});

/** Opens the Render window and waits until the invented picture is finished. */
async function makeRender(page: Page) {
  // The button does nothing while the 3D part is still loading.
  await openView(page, '3D');
  await expect(page.locator('#gl canvas')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Render', exact: true }).click();
  await expect(page.locator('#pt canvas')).toBeVisible();
  await expect(page.locator('#rnsave')).toHaveText('Save to quote');
  await expect(page.locator('#rnsave')).toBeDisabled();
  await finishRender(page);
}

const closeWindow = (page: Page) =>
  page.locator('#modal').getByRole('button', { name: 'Close' }).click();

async function saveRender(page: Page) {
  await makeRender(page);
  await page.getByRole('button', { name: 'Save to quote' }).click();
  await expect(page.locator('#rnsave')).toHaveText(/Saved to quote/);
  await expect(page.locator('#rnsave')).toBeDisabled();
  await expect(page.locator('#toast')).toContainText('is saved in the quote');
  await closeWindow(page);
}

/** How many pictures of renders are kept on this computer. */
const keptPictures = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((done, fail) => {
        const open = indexedDB.open('cabinet-studio-renders', 1);
        open.onupgradeneeded = () =>
          open.result.createObjectStore('pictures', { keyPath: 'id' }) as unknown;
        open.onerror = () => {
          fail(new Error('The pictures could not be read.'));
        };
        open.onsuccess = () => {
          const count = open.result.transaction('pictures').objectStore('pictures').count();
          count.onsuccess = () => {
            open.result.close();
            done(count.result);
          };
        };
      }),
  );

test('only renders that were saved are in the quote, and they stay there', async ({ page }) => {
  test.slow(); // GitHub's computers have no graphics card.
  await fakeRenders(page);
  await page.reload();
  await countPrints(page);
  const files: string[] = [];
  page.on('download', (file) => files.push(file.suggestedFilename()));

  // A finished render that was not saved leaves no trace.
  await makeRender(page);
  await closeWindow(page);
  expect(await printQuote(page)).toEqual([]);

  await saveRender(page);
  await saveRender(page);
  expect(files).toEqual([]);
  const names = page.getByLabel('Name of the render');
  await expect(names.nth(0)).toHaveValue('Render 1');
  await names.nth(1).fill('Evening');
  await names.nth(1).press('Enter');
  await page.locator('#main').getByRole('button', { name: 'Save this view' }).click();
  const printed = await printQuote(page);
  expect(printed.map(({ name, width }) => [name, width])).toEqual([
    ['Render 1', 1600],
    ['Evening', 1600],
    ['View 1', 1600],
  ]);

  // The plan has no strip, so the Presentation tab leads to it.
  await page.reload();
  await page.getByRole('tab', { name: 'Presentation' }).click();
  await page.getByRole('button', { name: 'Saved renders' }).click();
  await expect(names.nth(1)).toHaveValue('Evening');
  await expect(page.locator('.vp img[src^="data:"]')).toHaveCount(3);
  await page.getByRole('button', { name: 'Show this render' }).nth(1).click();
  await expect(page.locator('#modal h2')).toHaveText('Evening');
  await expect(page.locator('#modal img')).toBeVisible();
  await closeWindow(page);

  await page.getByLabel('Show in quote').nth(0).uncheck();
  await countPrints(page);
  const again = await printQuote(page);
  expect(again.map(({ name }) => name)).toEqual(['Evening', 'View 1']);
  // Compared here, because a failed comparison of the pictures would print them.
  expect(again[0]?.src === printed[1]?.src).toBe(true);
});

test('a render from before a change is marked in the app, not on the quote', async ({ page }) => {
  test.slow(); // GitHub's computers have no graphics card.
  await fakeRenders(page);
  await page.reload();
  await countPrints(page);
  await saveRender(page);
  const old = page.locator('.vw').getByText('Older than the design');
  await expect(old).toHaveCount(0);
  // The customer's name does not change the picture.
  await page.getByLabel('Project name').fill('Smith kitchen');
  await page.getByLabel('Project name').press('Enter');
  await expect(old).toHaveCount(0);

  await page.locator('[data-act="style"][data-k="color"][data-v="SW"]').click();
  await expect(old).toBeVisible();
  expect((await printQuote(page)).map(({ name }) => name)).toEqual(['Render 1']);
  await expect(page.locator('#print')).not.toContainText('Older');

  await page.reload();
  await openView(page, '3D');
  await expect(old).toBeVisible();
  await page.locator('[data-act="style"][data-k="color"][data-v="SE"]').click();
  await expect(old).toHaveCount(0);
});

test('saved renders travel in the file and are deleted when nobody uses them', async ({ page }) => {
  test.slow(); // GitHub's computers have no graphics card.
  await fakeRenders(page);
  await page.reload();
  await saveRender(page);
  await saveRender(page);
  const cards = page.getByLabel('Name of the render');
  await page.locator('.vw').nth(0).getByRole('button', { name: 'Delete' }).click();
  await expect(cards).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(cards).toHaveCount(2);
  await expect(page.locator('.vp img[src^="data:"]')).toHaveCount(2);
  await page.locator('.vw').nth(0).getByRole('button', { name: 'Delete' }).click();
  await expect(cards).toHaveCount(1);
  expect(await keptPictures(page)).toBe(2);
  // Undo ends with the reload, so the deleted picture goes too.
  await page.reload();
  await expect.poll(() => keptPictures(page)).toBe(1);

  await page.getByRole('tab', { name: 'Home' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save file' }).click();
  await page.getByRole('button', { name: 'Design file' }).click();
  const file = await readFile(await (await download).path());

  // A copy shares the picture. It stays until the last project that uses it is deleted.
  await openView(page, '3D');
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.locator('#modal').getByRole('button', { name: 'Copy' }).click();
  await expect(cards).toHaveCount(1);
  await page.evaluate(() => {
    window.confirm = () => true;
  });
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.locator('#modal').getByRole('button', { name: 'Delete' }).last().click();
  await expect(page.locator('#modal').getByRole('button', { name: 'Delete' })).toHaveCount(1);
  expect(await keptPictures(page)).toBe(1);
  await page.locator('#modal').getByRole('button', { name: 'New blank project' }).click();
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.locator('#modal').getByRole('button', { name: 'Delete' }).last().click();
  await expect.poll(() => keptPictures(page)).toBe(0);

  // The file brings the picture to a computer that never had it.
  await page.reload();
  await page.getByRole('button', { name: 'Projects' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open from file' }).click();
  await (
    await chooser
  ).setFiles({ name: 'kitchen.json', mimeType: 'application/json', buffer: file });
  await expect(planItems(page)).toHaveCount(20);
  await countPrints(page);
  expect((await printQuote(page)).map(({ name, width }) => [name, width])).toEqual([
    ['Render 2', 1600],
  ]);
  await openView(page, '3D');
  await expect(page.locator('.vp img[src^="data:"]')).toHaveCount(1);
});

test('a render that does not fit on the computer leaves the project as it was', async ({
  page,
}) => {
  await fakeRenders(page);
  await page.reload();
  const { origin } = new URL(page.url());
  const browser = await page.context().newCDPSession(page);
  const room = (size: { quotaSize?: number }) =>
    browser.send('Storage.overrideQuotaForOrigin', { origin, ...size });
  await room({ quotaSize: 1000 });
  await makeRender(page);
  const save = page.getByRole('button', { name: 'Save to quote' });
  await save.click();
  await expect(page.locator('#toast')).toContainText('no room left for the picture');
  await expect(page.locator('#toast')).toContainText('Your project is safe');

  // Projects are kept in another place, which can be full as well.
  await room({});
  await page.evaluate(() => {
    for (let size = 2 ** 22; size >= 1; size /= 2)
      try {
        localStorage.setItem(`filler${String(size)}`, 'x'.repeat(size));
        localStorage.setItem(`filler${String(size)}b`, 'x'.repeat(size));
      } catch {
        // Too large: the next one is half of it.
      }
  });
  await save.click();
  await expect(page.locator('#rnsave')).toHaveText('Save to quote');
  await expect(page.locator('#toast')).toContainText('no room left for the picture');
  await expect(page.getByLabel('Name of the render')).toHaveCount(0);

  // With room again the same button works, and nothing is there twice.
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage))
      if (key.startsWith('filler')) localStorage.removeItem(key);
  });
  await save.click();
  await expect(page.locator('#rnsave')).toHaveText(/Saved to quote/);
  await closeWindow(page);
  await expect(page.getByLabel('Name of the render')).toHaveCount(1);
  await page.reload();
  await expect(planItems(page)).toHaveCount(20);
});

test('a quote without saved views and renders has no pictures', async ({ page }) => {
  // Downloading a picture does not put it into the quote.
  await openView(page, '3D');
  await expect(page.locator('#gl canvas')).toBeVisible({ timeout: 20_000 });
  const download = page.waitForEvent('download');
  await page.locator('#main').getByRole('button', { name: 'Download picture' }).click();
  expect((await download).suggestedFilename()).toBe('Sample kitchen-3d.jpg');
  await page.getByRole('tab', { name: 'Presentation' }).click();
  await countPrints(page);
  expect(await printQuote(page)).toEqual([]);
  await expect(page.locator('#print img')).toHaveCount(0);
  await expect(page.locator('#print')).toContainText('Item list');
});

/** A kitchen on drawn walls: a range in the middle of the back wall between base and wall cabinets. */
async function rangeWall(page: Page) {
  await newProject(page);
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await pickShape(page, 'Box', '150', '125');
  await clickPlan(page, 72, 60);
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Items' }).click();
  await placeAt(page, 'RANGE36', 75, 12);
  await page.keyboard.press('Escape');
}

interface HoodItem {
  type: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  hood?: string;
  color?: string;
  band?: string;
}
const hoodOf = (page: Page) =>
  page.evaluate(() => {
    const id = JSON.parse(localStorage.getItem('kd.last') ?? '""') as string,
      all = JSON.parse(localStorage.getItem('kd.projects') ?? '{}') as Record<
        string,
        { items: HoodItem[] }
      >;
    return all[id]?.items.find((i) => i.type === 'hood');
  });

test('a wood hood goes over the range, up to the ceiling, and gets its own finishes and price', async ({
  page,
}) => {
  await rangeWall(page);
  await page.getByRole('button', { name: 'Hoods', exact: true }).click();
  await expect(page.locator('.card')).toHaveCount(40);
  await expect(page.locator('.card[data-code="WH-CURVE36"] svg path')).not.toHaveCount(0);
  await placeAt(page, 'WH-STRAP36', 76, 11);
  const range = page.locator('#svg .it').filter({ hasText: 'RANGE36' });
  await expect(range).toHaveCount(1);
  // Right over the range, with its back at the wall.
  await expect
    .poll(() => hoodOf(page))
    .toMatchObject({ hood: 'strap', x: 75, y: 11, z: 66, h: 30, d: 22, band: 'whiteoak' });
  await expect(page.locator('#svg .bad')).toHaveCount(0);
  await expect(page.locator('#svg .cw')).toHaveCount(0);

  const props = page.locator('#props');
  await props.getByLabel('Hood style').selectOption('Tapered chimney');
  await expect(props.locator('h3').first()).toContainText('WH-TAPER36');
  const body = props.getByRole('group', { name: 'Hood color' }),
    band = props.getByRole('group', { name: 'Band color' });
  await body.getByRole('button', { name: 'Navy' }).click();
  await expect.poll(() => hoodOf(page)).toMatchObject({ color: '#2c3b51' });
  await body.getByLabel('Any other color').fill('#7a1f2b');
  await expect.poll(() => hoodOf(page)).toMatchObject({ color: '#7a1f2b' });
  await expect(props).toContainText('Custom color');
  await body.getByRole('button', { name: 'Same as kitchen' }).click();
  await expect.poll(async () => (await hoodOf(page))?.color).toBeUndefined();
  await body.getByRole('button', { name: 'Walnut' }).click();
  await band.getByRole('button', { name: 'Change' }).click();
  await band.getByRole('button', { name: 'Honey' }).click();
  await props.getByLabel('Goes up to').selectOption('Top of cabinets');
  await expect(props.getByLabel('Height', { exact: true })).toHaveValue('18"');
  await props.getByLabel('Goes up to').selectOption('Ceiling');
  await expect(props.getByLabel('Height', { exact: true })).toHaveValue('30"');
  await props.getByLabel('Depth').fill('20');
  await props.getByLabel('Depth').press('Enter');
  expect(await hoodOf(page)).toMatchObject({ color: 'walnut', band: 'honey', d: 20, y: 10 });

  // Lower than wood may hang above a cooktop; its top stays at the ceiling.
  await props.getByLabel('From floor').fill('60');
  await props.getByLabel('From floor').press('Enter');
  await expect(props).toContainText('hangs 24" above RANGE36');
  await expect(props.getByLabel('Height', { exact: true })).toHaveValue('36"');
  await props.getByLabel('From floor').fill('66');
  await props.getByLabel('From floor').press('Enter');
  await expect(props).not.toContainText('above RANGE36');

  // A higher ceiling takes it along.
  await page.keyboard.press('Escape');
  await props.getByLabel('Ceiling', { exact: true }).fill('108');
  await props.getByLabel('Ceiling', { exact: true }).press('Enter');
  await expect.poll(() => hoodOf(page)).toMatchObject({ z: 66, h: 42 });

  await openView(page, 'Elevations');
  await expect(page.locator('#svg [data-id] .hd')).not.toHaveCount(0);

  // No price is made up: the list says so until the owner types one.
  await openView(page, 'Price list');
  const row = page.locator('.sheet').first().getByRole('row').filter({ hasText: 'WH-TAPER36' });
  await expect(row).toContainText('Walnut stain, band in Honey stain');
  await expect(row).toContainText('no price');
  await expect(page.locator('#main')).toContainText('A wood hood has no price yet');
  await openView(page, 'Plan');
  await page.locator('#svg .it').filter({ hasText: 'WH-TAPER36' }).click();
  await props.locator('[data-iset=price]').fill('1500');
  await props.locator('[data-iset=price]').press('Enter');
  await openView(page, 'Price list');
  await expect(row).toContainText('$1,500.00');
  await expect(page.locator('#main')).not.toContainText('A wood hood has no price yet');
});

test('a wood hood follows the color of the kitchen in 3D, and a steel hood stays as it was', async ({
  page,
}) => {
  await rangeWall(page);
  await placeAt(page, 'WH-BOX36', 75, 11);
  await expect.poll(() => hoodOf(page)).toMatchObject({ hood: 'box', x: 75 });
  expect(await hoodOf(page)).not.toHaveProperty('color');
  await openView(page, '3D');
  const canvas = page.locator('#gl canvas');
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Escape');
  const seen = async () => (await canvas.screenshot()).toString('base64');
  const before = await seen();
  await page
    .locator('#props')
    .getByRole('button', { name: /Evergreen/ })
    .click();
  await expect.poll(seen).not.toBe(before);
  // A click on the hood in 3D shows its colors.
  const box = (await canvas.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  const colors = page.locator('#props').getByRole('group', { name: 'Hood color' });
  await expect(async () => {
    for (const up of [0.2, 0.3, 0.4]) {
      if (await colors.isVisible()) return;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height * up);
    }
    await expect(colors).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await colors.getByRole('button', { name: 'Navy' }).click();
  await expect.poll(() => hoodOf(page)).toMatchObject({ color: '#2c3b51' });

  await openView(page, 'Plan');
  await page.locator('#svg .it').filter({ hasText: 'WH-BOX36' }).click();
  await page.keyboard.press('Delete');
  await placeAt(page, 'HOOD36', 75, 10);
  await expect.poll(() => hoodOf(page)).toMatchObject({ x: 75, y: 10, z: 66, h: 30 });
  expect(await hoodOf(page)).not.toHaveProperty('hood');
  await expect(page.locator('#props').getByLabel('Swap to').locator('option')).toHaveCount(3);
  await expect(page.locator('#props').getByLabel('Hood style')).toHaveCount(0);
});

/** A small invented kitchen between walls that the user drew, without the built-in room. */
async function slidesKitchen(page: Page) {
  await page.getByRole('tab', { name: 'Room layout' }).click();
  await page.locator('#svg').hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  await pickShape(page, 'Box', '150', '125');
  await clickPlan(page, 300, 70);
  await expect.poll(async () => (await roomOf(page)).walls.length).toBe(4);
  await page.keyboard.press('Escape');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete this room' }).click();
  const { walls } = await roomOf(page);
  const left = Math.min(...walls.flatMap((wall) => [wall.ax, wall.bx]));
  const top = Math.min(...walls.flatMap((wall) => [wall.ay, wall.by]));
  await placeAt(page, 'B24', left + 60, top + 15);
  await placeAt(page, 'SB36', left + 92, top + 15);
  await placeAt(page, 'B18', left + 15, top + 90);
  await page.keyboard.press('Escape');
  expect((await roomOf(page)).items).toBe(3);
}

/** Saves the presentation from the open window and reads it. */
async function savePresentation(page: Page) {
  const download = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Save PowerPoint' }).click();
  const file = await download;
  await expect(page.locator('#modal')).not.toHaveClass(/on/);
  return { name: file.suggestedFilename(), ...(await readPresentation(file)) };
}

test('PowerPoint saves the pictures, drawings and finishes, and prices only when ticked', async ({
  page,
}) => {
  test.slow(); // GitHub's computers have no graphics card.
  await fakeRenders(page);
  await page.evaluate(() => {
    localStorage.setItem(
      'kd.settings',
      JSON.stringify({ theme: 'dark', company: 'Oak & Stone', phone: '555-0199' }),
    );
  });
  await page.reload();
  await newProject(page);
  await setPrices(page, { B24: 1234.56, B18: 1234.56, SB36: 1234.56 });
  await openView(page, 'Price list');
  // Beside the button that prints the quote, and it looks the same.
  const button = page.locator('#main').getByRole('button', { name: 'PowerPoint' });
  const print = page.locator('#main').getByRole('button', { name: 'Print quote / PDF' });
  const [a, b] = [await print.boundingBox(), await button.boundingBox()];
  if (!a || !b) throw new Error('A button is not on the page');
  expect([b.y, b.height]).toEqual([a.y, a.height]);
  expect(b.x - a.x - a.width).toBeGreaterThan(0);
  expect(b.x - a.x - a.width).toBeLessThan(20);
  await expect(button).toHaveClass((await print.getAttribute('class')) ?? '');
  await button.click();
  await expect(page.locator('#toast')).toContainText('Put cabinets in the kitchen first');

  // The walls are drawn beside the sample kitchen, whose room is then deleted.
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'Open sample kitchen' }).click();
  await slidesKitchen(page);
  await page.getByLabel('Project name').fill('Kitchen <1> & bar');
  await page.getByLabel('Project name').press('Enter');
  await openView(page, 'Price list');
  await page.locator('[data-set="customer"]').fill('Maria Example');
  await page.locator('[data-set="customer"]').press('Enter');
  await saveRender(page);
  await page.locator('#main').getByRole('button', { name: 'Save this view' }).click();

  const open = async () => {
    await openView(page, 'Price list');
    await button.click();
    await expect(page.locator('#modal h2')).toHaveText('PowerPoint');
  };
  const tick = (name: string) =>
    page.locator('#modal').getByRole('checkbox', { name: new RegExp(`^${name}`) });
  await open();
  await expect(page.locator('#modal img[src^="data:"]')).toHaveCount(2, { timeout: 20_000 });
  await expect(tick('Price')).not.toBeChecked();
  await tick('Cabinet list').check();
  const { name, slides, xml } = await savePresentation(page);
  expect(name).toBe('Kitchen -1- & bar.pptx');
  expect(slides.map(({ title }) => title)).toEqual([
    'Kitchen <1> & bar',
    'Render 1',
    'View 1',
    'Floor plan',
    'Wall A and Wall D',
    'Finishes',
    'Cabinet list',
  ]);
  const [first, render, view, plan, walls, finishes, list] = slides;
  expect(first?.texts).toEqual(
    expect.arrayContaining(['Maria Example', 'Oak & Stone', '555-0199']),
  );
  // The first slide has the render, which is better than a view.
  expect(first?.pictures['Kitchen <1> & bar']?.equals(render?.pictures['Render 1'] ?? PIXEL)).toBe(
    true,
  );
  expect(view?.pictures['View 1']?.length).toBeGreaterThan(5000);
  expect(Object.keys(walls?.pictures ?? {})).toHaveLength(2);
  expect(finishes?.tables).toBe(1);
  expect(finishes?.texts).toEqual(
    expect.arrayContaining(['Shaker Evergreen (SE)', 'Marble', 'Subway tile', 'Oak', 'Brass']),
  );
  expect(list?.tables).toBe(1);
  expect(list?.texts).toEqual(expect.arrayContaining(['B24', 'SB36', 'B18']));
  // The LineCraft prices of the cabinets, or any other money.
  expect(xml).not.toMatch(/\$|1,?234|3,?703/);

  // The drawing is on white paper although the app is dark, and there is something on it.
  const planPicture = plan?.pictures['The floor plan from above, with sizes'] ?? PIXEL;
  const shades = await page.evaluate(
    async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [image.naturalWidth, image.naturalHeight];
      const paint = canvas.getContext('2d');
      paint?.drawImage(image, 0, 0);
      const data = paint?.getImageData(0, 0, canvas.width, canvas.height).data ?? [];
      let white = 0;
      let dark = 0;
      for (let n = 0; n < data.length; n += 4) {
        if ((data[n] ?? 0) > 235) white++;
        if ((data[n] ?? 0) < 130) dark++;
      }
      return {
        width: canvas.width,
        white: (4 * white) / data.length,
        dark: (4 * dark) / data.length,
      };
    },
    `data:image/png;base64,${planPicture.toString('base64')}`,
  );
  expect(shades.width).toBeGreaterThan(1200);
  expect(shades.white).toBeGreaterThan(0.6);
  expect(shades.dark).toBeGreaterThan(0.01);

  // Only the price, which has to be ticked again every time. The other ticks are remembered.
  await open();
  await expect(tick('Cabinet list')).toBeChecked();
  for (const part of ['Render 1', 'View 1', 'Floor plan', 'Walls', 'Finishes', 'Cabinet list'])
    await tick(part).uncheck();
  await tick('Price').check();
  const priced = await savePresentation(page);
  expect(priced.slides.map(({ title }) => title)).toEqual(['Kitchen <1> & bar', 'Price']);
  await openView(page, 'Price list');
  const total = await page.locator('#main .tot tr.g .num').first().textContent();
  expect(priced.slides[1]?.texts.slice(-2)).toEqual(['Total', total]);
  await open();
  await expect(tick('Price')).not.toBeChecked();
  await expect(tick('Floor plan')).not.toBeChecked();
});

test('the presentation names the handle shape, the new stone and the wood hood', async ({
  page,
}) => {
  await rangeWall(page);
  await placeAt(page, 'WH-STRAP36', 76, 11);
  await placeAt(page, 'B24', 40, 14);
  await page.keyboard.press('Escape');
  const props = page.locator('#props');
  await props.getByRole('button', { name: 'White, gold veins', exact: true }).click();
  await props.getByRole('button', { name: 'Cup pulls and knobs', exact: true }).click();
  await openView(page, 'Price list');
  await page.getByRole('button', { name: 'PowerPoint', exact: true }).click();
  const { slides } = await savePresentation(page);
  expect(slides.find(({ title }) => title === 'Finishes')?.texts).toEqual(
    expect.arrayContaining([
      'White, gold veins',
      'Cup pulls and knobs',
      'Wood hood',
      'Angled with straps, straps in Natural white oak stain',
    ]),
  );
});
