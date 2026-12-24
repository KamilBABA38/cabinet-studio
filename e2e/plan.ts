import type { Page, Route } from '@playwright/test';

/**
 * An invented plan, and what the free reader on this computer would copy from it: texts and
 * rectangles, each with its place on the page from 0 to 1000.
 */
const mark = (t: string, ...b: number[]) => ({ t, b });

export const MARKS = {
  room: [147, 285, 853, 747],
  texts: [
    mark("13'", 470, 255, 510, 275),
    mark("11'", 866, 505, 905, 525),
    mark("8' ceiling", 300, 600, 420, 620),
    mark('window 36 x 42', 400, 225, 560, 245),
    mark('door', 640, 760, 690, 780),
    mark('W2430', 270, 345, 350, 365),
    mark('B24', 285, 317, 333, 337),
    mark('SB36', 420, 317, 468, 337),
    mark('DW 24', 556, 317, 604, 337),
    mark('LSB36', 748, 338, 796, 358),
    mark('RANGE 30', 755, 453, 843, 473),
    mark('B31', 775, 558, 823, 578),
  ],
  boxes: [
    [255, 285, 363, 369],
    [363, 285, 526, 369],
    [526, 285, 634, 369],
    [690, 285, 853, 412],
    [745, 412, 853, 515],
    [745, 515, 853, 621],
  ],
};
/** The second page has only a note on it. */
export const NOTE = {
  room: [0, 0, 0, 0],
  texts: [mark('Gas line stays where it is', 147, 230, 500, 250)],
  boxes: [],
};

export const SERVICE = 'http://127.0.0.1:11434/**';
/** The Windows app passes the request on by itself. */
export const APP_SERVICE = 'https://reader.localhost/chat';

/** Answers like the program on this computer that runs the AI model. */
export async function sendAnswer(route: Route, answer: unknown, stop = 'stop') {
  await route.fulfill({
    headers: { 'access-control-allow-origin': '*' },
    json: { message: { role: 'assistant', content: JSON.stringify(answer) }, done_reason: stop },
  });
}

function makePdf(objects: string[]): Buffer {
  let pdf = '%PDF-1.4\n';
  const starts = objects.map((o, k) => {
    const start = pdf.length;
    pdf += `${String(k + 1)} 0 obj\n${o}\nendobj\n`;
    return start;
  });
  const table = pdf.length;
  pdf += `xref\n0 ${String(objects.length + 1)}\n0000000000 65535 f \n`;
  pdf += starts.map((s) => `${String(s).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<</Size ${String(objects.length + 1)}/Root 1 0 R>>\nstartxref\n${String(table)}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

/**
 * A PDF with a floor plan on page 1 and a note on page 2. From a design program (`digital`) the note
 * comes first, and the cabinet codes are texts. Otherwise they are missing, as in a scan.
 */
export function planPdf(digital = false): Buffer {
  const text = (x: number, y: number, t: string) =>
    `BT /F1 14 Tf ${String(x)} ${String(y)} Td (${t}) Tj ET`;
  const pages = [
    [
      '3 w 90 200 432 366 re S 1 w',
      '156 500 66 66 re S 222 500 100 66 re S 322 500 66 66 re S 422 466 100 100 re S',
      '456 384 66 82 re S 456 300 66 84 re S',
      text(290, 580, "13'"),
      text(530, 380, "11'"),
      text(290, 180, "13'"),
      ...(digital
        ? [
            text(172, 528, 'B24'),
            text(254, 528, 'SB36'),
            text(340, 528, 'DW'),
            text(446, 520, 'LSB36'),
            text(470, 420, 'RANGE 30'),
            text(466, 340, 'B31'),
          ]
        : []),
    ],
    [text(90, 600, 'Gas line stays where it is')],
  ].map((lines) => lines.join('\n'));
  if (digital) pages.reverse();
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[4 0 R 6 0 R]/Count 2>>',
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
    ...pages.flatMap((content, k) => [
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents ${String(5 + 2 * k)} 0 R>>`,
      `<</Length ${String(content.length)}>>\nstream\n${content}\nendstream`,
    ]),
  ];
  return makePdf(objects);
}

/**
 * An invented plan as a design program saves it: walls and cabinets are outlines to scale, codes are
 * texts. A wall at the top and one at the right, and a vanity with walls of its own left of them. 1.5
 * points an inch.
 */
export function linesPdf(): Buffer {
  const at = (x: number, y: number) => [180 + 1.5 * x, 700 - 1.5 * y].map(String).join(' ');
  const path = (...points: [number, number][]) =>
    `${points.map(([x, y], k) => `${at(x, y)} ${k ? 'l' : 'm'}`).join(' ')} s`;
  const rect = (x: number, y: number, w: number, d: number) =>
    path([x, y], [x + w, y], [x + w, y + d], [x, y + d]);
  // The front has marks where the doors end.
  const down = (x: number, y: number, w: number, d: number) =>
    path([x, y], [x + w, y], [x + w, y + d], [x + w - 3, y + d], [x + 3, y + d], [x, y + d]);
  const text = (x: number, y: number, t: string) => `BT /F1 5 Tf ${at(x, y)} Td (${t}) Tj ET`;
  const content = [
    rect(0, 0, 124.5, 4.5),
    rect(120, 0, 4.5, 100),
    rect(24, -0.5, 36, 5.5),
    down(0, 4.5, 24, 24),
    down(24, 4.5, 36, 24),
    rect(60, 4.5, 24, 24),
    path([84, 4.5], [120, 4.5], [120, 40.5], [96, 40.5], [96, 28.5], [84, 28.5]),
    path([96, 40.5], [120, 40.5], [120, 58.5], [96, 58.5], [96, 55.5], [96, 43.5]),
    down(0, 4.5, 24, 12),
    rect(-70, 20, 4.5, 60),
    rect(-70, 20, 30, 4.5),
    path([-65.5, 24.5], [-44.5, 24.5], [-44.5, 27.5], [-44.5, 45.5], [-44.5, 48.5], [-65.5, 48.5]),
    text(-60, 38, 'V2421'),
    text(8, 24, 'B24'),
    text(38, 24, 'SB36'),
    text(62, 24, 'DISHWASHER'),
    text(98, 24, 'LSB36'),
    text(104, 50, 'B18-L'),
    text(8, 12, 'W2430'),
  ].join('\n');
  return makePdf([
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[4 0 R]/Count 1>>',
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents 5 0 R>>',
    `<</Length ${String(content.length)}>>\nstream\n${content}\nendstream`,
  ]);
}

export async function choosePlan(
  page: Page,
  file = { name: 'plan.pdf', mimeType: 'application/pdf', buffer: planPdf() },
) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Choose files|Add more pages/ }).click();
  await (await chooser).setFiles(file);
}

const long = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
/** A PDF that is a black scan in the JBIG2 format of office scanners. */
export function scannedPdf(): Buffer {
  const segment = (n: number, type: number, data: number[]) => [
    ...long(n),
    type,
    0,
    1,
    ...long(data.length),
    ...data,
  ];
  const scan = Buffer.from([
    ...segment(0, 48, [...long(8), ...long(8), ...long(0), ...long(0), 0, 0, 0]),
    // 8 x 8 black points, in the coding of fax machines
    ...segment(1, 38, [
      ...[...long(8), ...long(8), ...long(0), ...long(0), 0, 1],
      ...[0b00100110, 0b10100010, 0b11111111, 0b11111110, 0b00000000, 0b00010000, 0b00000001],
    ]),
  ]);
  const draw = 'q 612 0 0 792 0 0 cm /I Do Q';
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>',
    `<</Length ${String(draw.length)}>>\nstream\n${draw}\nendstream`,
    `<</Type/XObject/Subtype/Image/Width 8/Height 8/BitsPerComponent 1/ColorSpace/DeviceGray/Filter/JBIG2Decode/Length ${String(scan.length)}>>\nstream\n${scan.toString('latin1')}\nendstream`,
  ];
  return makePdf(objects);
}
