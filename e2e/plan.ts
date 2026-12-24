import type { Page, Route } from '@playwright/test';

/**
 * An invented plan and an invented answer to it. The answer is written by hand in the shape that
 * the app asks the AI service for. It was not recorded from a real reading.
 */
const size = (value: number | null, written = '', sure = value !== null) => ({
  value,
  written,
  sure,
});
const none = size(null);
const wall = (id: string, length: ReturnType<typeof size>, drawn: number) => ({
  id,
  length,
  drawn,
  corner: 90,
  cornerSure: true,
  open: false,
  page: 1,
});
const item = (kind: string, at: string, place: number, more: object = {}) => ({
  kind,
  row: 'floor',
  wall: at,
  code: '',
  label: '',
  width: none,
  height: none,
  depth: none,
  from: none,
  place,
  hinge: 'none',
  page: 1,
  sure: true,
  ...more,
});

export const ANSWER = {
  name: 'Oak Street kitchen',
  customer: 'Test Customer',
  address: '',
  ceiling: size(96, `8'`),
  closed: true,
  walls: [
    wall('A', size(156, `13'`), 520),
    wall('B', size(132, `11'`), 440),
    wall('C', size(156, `13'`), 520),
    wall('D', none, 440),
  ],
  openings: [
    {
      kind: 'window',
      wall: 'A',
      width: size(36, '36'),
      height: size(42, '42'),
      sill: size(38, '38'),
      from: size(48, '48'),
      place: 0.42,
      page: 1,
      sure: true,
    },
    {
      kind: 'door',
      wall: 'C',
      width: none,
      height: size(80, '80'),
      sill: none,
      from: size(100, '100'),
      place: 0.74,
      page: 1,
      sure: true,
    },
  ],
  islands: [],
  items: [
    item('base', 'A', 0.15, { code: 'B24', from: size(24, '24') }),
    item('sink', 'A', 0.42, { code: 'SB36' }),
    item('dish', 'A', 0.62, { width: size(24, '24') }),
    item('corner', 'B', 0.13, { code: 'LSB36' }),
    item('range', 'B', 0.45, { width: size(30, '30') }),
    item('base', 'B', 0.7, { code: 'B31', width: size(31, '31?', false) }),
    item('wall', 'A', 0.15, { row: 'upper', code: 'W2430', from: size(24, '24') }),
    item('hood', 'B', 0.45, { row: 'upper', width: size(30, '30') }),
  ],
  notes: [{ text: 'Gas line stays where it is', page: 2 }],
  doubts: [{ text: 'Page 2 shows a second sink that is crossed out.', page: 2 }],
};

/** Answers like the AI service: a stream of events that ends with the whole description. */
export async function sendAnswer(route: Route, answer: unknown, stop = 'end_turn') {
  const usage = {
    input_tokens: 12_000,
    output_tokens: 9_000,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
  };
  const events = [
    {
      type: 'message_start',
      message: {
        id: 'msg_test',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-6',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { ...usage, output_tokens: 1 },
      },
    },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ...(JSON.stringify(answer).match(/[^]{1,500}/g) ?? []).map((text) => ({
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text },
    })),
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage },
    { type: 'message_stop' },
  ];
  await route.fulfill({
    contentType: 'text/event-stream',
    headers: { 'access-control-allow-origin': '*' },
    body: events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''),
  });
}

export const SERVICE = 'https://api.anthropic.com/**';
/** Looks like a key and is none. */
export const NO_KEY = 'sk-ant-test-0000000000000000000000';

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
