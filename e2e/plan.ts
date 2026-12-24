import type { Page, Route } from '@playwright/test';

/**
 * An invented plan, and what the free reader on this computer would copy from it: texts and
 * rectangles, each with its place on the page from 0 to 1000.
 */
const mark = (text: string, ...bbox_2d: number[]) => ({ text, bbox_2d });

export const MARKS = {
  room: [147, 285, 853, 747],
  texts: [
    mark("13'", 470, 255, 510, 275),
    mark("11'", 866, 505, 905, 525),
    mark("8' ceiling", 300, 600, 420, 620),
    mark('window 36 x 42', 400, 225, 560, 245),
    mark('door', 640, 760, 690, 780),
    mark('W2430', 270, 345, 350, 365),
  ],
  boxes: [
    mark('B24', 255, 285, 363, 369),
    mark('SB36', 363, 285, 526, 369),
    mark('DW 24', 526, 285, 634, 369),
    mark('LSB36', 690, 285, 853, 412),
    mark('RANGE 30', 745, 412, 853, 515),
    mark('B31', 745, 515, 853, 621),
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

/** A PDF with a floor plan on page 1 and a note on page 2. */
export function planPdf(): Buffer {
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
      text(172, 528, 'B24'),
      text(254, 528, 'SB36'),
      text(340, 528, 'DW'),
      text(446, 520, 'LSB36'),
      text(470, 420, '30'),
      text(466, 340, 'B31'),
    ],
    [text(90, 600, 'Gas line stays where it is')],
  ].map((lines) => lines.join('\n'));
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
