import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { lineCraftItems } from './linecraft.js';
import { enough, planFromMarks, sortText, textsOf } from './planmarks.js';
import { checkReading } from './planread.js';

const items = lineCraftItems(),
  find = (code) => {
    const q = String(code)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    return [items.find((i) => i.code.replace(/[^A-Z0-9]/g, '') === q) ?? null, null];
  },
  m = (text, ...bbox_2d) => ({ text, bbox_2d });

/* What the free reader really answered for one invented plan, drawn in four handwritings and in type. The
   rectangles are never quite right, and one drawn box became two. */
const READ = {
  print: {
    room: [196, 130, 900, 870],
    texts: [
      m('window 36 x 42', 316, 32, 540, 80),
      m(`13' 6"`, 456, 70, 540, 100),
      m('B24', 210, 130, 300, 240),
      m('W2430', 210, 240, 300, 290),
      m('SB36', 300, 130, 450, 290),
      m('DW 24', 450, 130, 600, 290),
      m('LSB36', 680, 130, 870, 340),
      m('RANGE 30', 680, 340, 870, 490),
      m('B33', 680, 490, 870, 640),
      m('34 1/2"', 90, 300, 196, 360),
      m(`8' ceiling`, 316, 580, 450, 630),
      m('gas line stays here', 270, 670, 500, 720),
      m('door 32"', 210, 870, 380, 920),
      m(`11' 4"`, 870, 490, 900, 640),
    ],
    boxes: [
      m('B24', 210, 130, 300, 240),
      m('W2430', 210, 240, 300, 290),
      m('SB36', 300, 130, 450, 290),
      m('DW 24', 450, 130, 600, 290),
      m('LSB36', 680, 130, 870, 340),
      m('RANGE 30', 680, 340, 870, 490),
      m('B33', 680, 490, 870, 640),
    ],
  },
  ink: {
    room: [195, 130, 895, 867],
    texts: [
      m('window 36 x 42', 320, 22, 500, 70),
      m(`13' 6"`, 457, 63, 500, 100),
      m('B24', 215, 160, 275, 210),
      m('W2430', 215, 220, 295, 270),
      m('SB36', 345, 160, 435, 210),
      m('DW 24', 495, 160, 585, 210),
      m('LSB36', 705, 160, 815, 210),
      m('RANGE 30', 705, 370, 875, 470),
      m('B33', 705, 500, 815, 600),
      m(`8' ceiling`, 320, 580, 400, 630),
      m('gas line stays here', 275, 670, 475, 720),
      m('34 1/2"', 85, 290, 185, 340),
      m(`11' 4"`, 885, 530, 935, 630),
      m('door 32"', 215, 880, 315, 930),
    ],
    boxes: [
      m('B24', 195, 130, 320, 290),
      m('W2430', 195, 290, 320, 340),
      m('SB36', 320, 130, 470, 290),
      m('DW 24', 470, 130, 620, 290),
      m('LSB36', 620, 130, 895, 350),
      m('RANGE 30', 705, 350, 895, 500),
      m('B33', 705, 500, 895, 650),
    ],
  },
  script: {
    room: [195, 130, 900, 870],
    texts: [
      m('window 36 x 42', 320, 20, 550, 80),
      m(`13' 6"`, 450, 70, 550, 100),
      m('B24', 210, 140, 290, 210),
      m('W2430', 210, 210, 290, 280),
      m('SB36', 310, 140, 430, 210),
      m('DW 24', 450, 140, 570, 210),
      m('LSB36', 670, 140, 850, 280),
      m('RANGE 30', 670, 300, 850, 440),
      m('B33', 670, 440, 850, 600),
      m('34 1/2"', 90, 290, 190, 360),
      m(`8' ceiling`, 320, 580, 440, 630),
      m('gas line stays here', 270, 660, 490, 720),
      m(`11' 4"`, 850, 440, 900, 660),
      m('door 32"', 210, 870, 350, 930),
    ],
    boxes: [
      m('B24', 210, 140, 290, 210),
      m('W2430', 210, 210, 290, 280),
      m('SB36', 310, 140, 430, 210),
      m('DW 24', 450, 140, 570, 210),
      m('LSB36', 670, 140, 850, 280),
      m('RANGE 30', 670, 300, 850, 440),
      m('B33', 670, 440, 850, 600),
    ],
  },
  italic: {
    room: [196, 130, 894, 866],
    texts: [
      m('window 36 x 42', 320, 20, 496, 60),
      m(`13' 6"`, 460, 60, 500, 90),
      m('B24', 210, 160, 270, 200),
      m('W2430', 210, 230, 290, 270),
      m('SB36', 340, 160, 420, 200),
      m('DW 24', 490, 160, 570, 200),
      m('LSB36', 700, 160, 820, 200),
      m('RANGE 30', 700, 360, 820, 440),
      m('B33', 700, 480, 820, 560),
      m(`34 1/2"`, 80, 300, 170, 340),
      m(`8' ceiling`, 320, 580, 410, 620),
      m('gas line stays here', 270, 670, 470, 710),
      m(`11' 4"`, 880, 520, 920, 620),
      m(`door 32"`, 210, 860, 300, 900),
    ],
    boxes: [
      m('B24', 196, 130, 320, 290),
      m('W2430', 196, 290, 320, 866),
      m('SB36', 320, 130, 490, 290),
      m('DW 24', 490, 130, 620, 290),
      m('LSB36', 620, 130, 894, 360),
      m('RANGE 30', 700, 360, 894, 520),
      m('B33', 700, 520, 894, 680),
    ],
  },
  typed: {
    room: [195, 131, 895, 870],
    texts: [
      m('window 36 x 42', 320, 18, 490, 56),
      m(`13' 6"`, 465, 56, 515, 87),
      m(`34 1/2"`, 85, 306, 145, 344),
      m(`8' ceiling`, 320, 590, 420, 638),
      m('gas line stays here', 275, 690, 485, 738),
      m(`door 32"`, 220, 890, 300, 928),
      m(`11' 4"`, 895, 540, 935, 638),
    ],
    boxes: [
      m('B24', 195, 131, 320, 296),
      m('W2430', 195, 231, 320, 296),
      m('SB36', 320, 131, 470, 296),
      m('DW 24', 470, 131, 605, 296),
      m('LSB36', 685, 131, 895, 356),
      m('RANGE 30', 685, 356, 895, 521),
      m('B33', 685, 521, 895, 711),
    ],
  },
  /* a crooked photo of the "ink" page: small gaps between the boxes that are not on the plan */
  photo: {
    room: [226, 183, 843, 815],
    texts: [
      m('window 36 x 42', 330, 113, 492, 152),
      m(`13' 6"`, 462, 143, 513, 173),
      m('B24', 246, 237, 306, 277),
      m('W2430', 246, 297, 316, 337),
      m('SB36', 370, 237, 440, 277),
      m('DW 24', 494, 237, 564, 277),
      m('LSB36', 692, 237, 772, 277),
      m('RANGE 30', 692, 397, 812, 457),
      m('B33', 722, 547, 782, 587),
      m(`34 1/2"`, 136, 363, 216, 403),
      m(`8' ceiling`, 346, 577, 426, 617),
      m('gas line stays here', 316, 647, 486, 687),
      m(`door 32"`, 266, 827, 356, 867),
      m(`11' 4"`, 843, 507, 883, 587),
    ],
    boxes: [
      m('B24', 226, 213, 326, 347),
      m('SB36', 346, 213, 466, 347),
      m('DW 24', 486, 213, 586, 347),
      m('LSB36', 672, 213, 832, 383),
      m('RANGE 30', 672, 383, 832, 517),
      m('B33', 672, 517, 832, 651),
    ],
  },
};
const plan = (...pages) =>
  checkReading(
    planFromMarks(
      pages.map((p) => ({ w: 1500, h: 1050, ...p })),
      find,
    ),
    pages.length,
  );
const says = (p) => p.doubts.map((d) => d.text).join('\n');

describe('a plan that the free reader really read', () => {
  it.each(Object.keys(READ))('becomes the same room in the handwriting "%s"', (hand) => {
    const p = plan(READ[hand]);
    expect(p.walls.map((w) => [w.id, w.length.value])).toEqual([
      ['A', 162],
      ['B', 136],
      ['C', null],
      ['D', null],
    ]);
    expect(p.closed).toBe(true);
    expect(p.ceiling.value).toBe(96);
    expect(p.items.map((i) => [i.wall, i.row, i.code || i.kind]).sort()).toEqual([
      ['A', 'floor', 'B24'],
      ['A', 'floor', 'SB36'],
      ['A', 'floor', 'dish'],
      ['A', 'upper', 'W2430'],
      ['B', 'floor', 'B33'],
      ['B', 'floor', 'LSB36'],
      ['B', 'floor', 'range'],
    ]);
    expect(p.items.filter((i) => i.wall === 'B').map((i) => i.code || i.width.value)).toEqual([
      'LSB36',
      30,
      'B33',
    ]);
    expect(p.openings.map((o) => [o.kind, o.wall, o.width.value, o.height.value])).toEqual([
      ['window', 'A', 36, 42],
      ['door', 'C', 32, null],
    ]);
    /* the sink base and the dishwasher follow the first cabinet without a gap */
    const top = p.items.filter((i) => i.wall === 'A' && i.row === 'floor');
    expect(top.map((i) => Math.round(i.place * 162))).toEqual([12, 42, 72]);
    /* seen from inside the room, the door is at the right end of the lower wall */
    expect(p.openings[1].place).toBeGreaterThan(0.8);
    expect(p.notes.map((n) => n.text)).toEqual(['gas line stays here']);
    expect(p.islands).toEqual([]);
    /* a size that is not the length of the wall is asked about, not used or dropped */
    expect(says(p)).toContain('34 1/2" is written at the left side');
  });
});

describe('what a text is', () => {
  it.each([
    ['B 24', { is: 'item', code: 'B24', kind: 'base' }],
    ['sb36', { is: 'item', code: 'SB36', kind: 'sink' }],
    ['B31', { is: 'item', code: 'B31', kind: 'base', width: { value: 31 } }],
    ['W3142', { is: 'item', kind: 'wall', width: { value: 31 }, height: { value: 42 } }],
    ['Range hood 36', { is: 'item', kind: 'hood' }],
    ['D/W', { is: 'item', kind: 'dish' }],
    ['REF 36"', { is: 'item', kind: 'fridge' }],
    ['9 ft ceiling', { is: 'ceiling', size: { value: 108 } }],
    ['ceiling 96"', { is: 'ceiling', size: { value: 96 } }],
    ['ceiling 8', { is: 'ceiling', size: { value: 96, sure: false } }],
    ['Window 36" x 42"', { is: 'opening', kind: 'window', height: { value: 42 } }],
    ['door', { is: 'opening', kind: 'door', width: { value: null } }],
    [`12'-6 1/2"`, { is: 'size', size: { value: 150.5 } }],
    ['refinish the floor', { is: 'note' }],
    ['call Bob', { is: 'note' }],
  ])('%s', (t, want) => expect(sortText(t, find)).toMatchObject(want));
});

describe('the room', () => {
  const room = [100, 100, 900, 900];
  it('adds up a chain of sizes along one wall', () => {
    const p = plan({
      room,
      w: 1000,
      h: 1000,
      texts: [
        m('60"', 200, 50, 260, 80),
        m('36"', 450, 50, 500, 80),
        m('64"', 700, 50, 760, 80),
        m('160"', 930, 480, 990, 520),
      ],
      boxes: [],
    });
    expect(p.walls[0].length).toEqual({ value: 160, written: '60" + 36" + 64"', sure: false });
    expect(p.walls[1].length.value).toBe(160);
  });
  it('makes an island of cabinets in the middle and says so', () => {
    const p = plan({
      room,
      texts: [m(`14'`, 480, 40, 520, 70)],
      boxes: [m('DB30-3', 520, 480, 640, 580), m('B24', 400, 480, 520, 580)],
    });
    expect(p.items.map((i) => [i.wall, i.code])).toEqual([
      ['I1', 'B24'],
      ['I1', 'DB30-3'],
    ]);
    expect(says(p)).toContain('taken as an island');
  });
  it('keeps boxes together that are drawn together, when the sketch is not to scale', () => {
    /* 24 + 36 + 24 on a wall of 162 end at 84, but they are drawn as if they ended at 105 */
    const p = plan({
        room,
        texts: [m(`13' 6"`, 480, 40, 520, 70)],
        boxes: [
          m('B24', 100, 100, 240, 260),
          m('SB36', 242, 100, 410, 260),
          m('DW 24', 412, 100, 620, 260),
        ],
      }),
      mids = p.items.map((i) => Math.round(i.place * 162));
    expect(mids).toEqual([12, 42, 72]);
  });
  it('puts a corner cabinet on the wall to the right of its corner', () => {
    const at = (...b) => plan({ room, texts: [], boxes: [m('LSB36', ...b)] }).items[0].wall;
    expect(at(700, 100, 900, 300)).toBe('B');
    expect(at(700, 700, 900, 900)).toBe('C');
    expect(at(100, 700, 300, 900)).toBe('D');
    expect(at(100, 100, 300, 300)).toBe('A');
  });
  it('takes the room from the page with the cabinets and keeps the other texts', () => {
    const p = plan(
      { room, texts: [m('white shaker, call first', 200, 200, 600, 300)], boxes: [] },
      { ...READ.print },
    );
    expect(p.walls[0].page).toBe(2);
    expect(p.notes.map((n) => [n.text, n.page])).toContainEqual(['white shaker, call first', 1]);
    expect(says(p)).toContain('The room is taken from page 2');
  });
  it('takes the room from the page that the user chose, and keeps the numbers of the pages', () => {
    const page = (n, ...codes) => ({
        room: [100, 100, 900, 900],
        texts: codes.map((text, k) => ({ text, bbox_2d: [120 + 90 * k, 120, 180 + 90 * k, 160] })),
        boxes: [],
        w: 1500,
        h: 1050,
        page: n,
      }),
      pages = [page(2, 'B24', 'B30'), page(5, 'B18')],
      find = (code) => [lineCraftItems().find((i) => i.code === code) ?? null, null],
      codes = (chosen) => planFromMarks(pages, find, chosen).items.map((i) => [i.code, i.page]);
    expect(codes(5)).toEqual([['B18', 5]]);
    expect(codes(2)).toEqual([
      ['B24', 2],
      ['B30', 2],
    ]);
    expect(codes(undefined)).toHaveLength(2);
  });
  it('puts the pieces of a word in a PDF together, and nothing else', () => {
    const at = (text, ...box) => ({ text, box });
    expect(
      textsOf(
        [
          at("13'", 100, 50, 120, 62),
          at('6"', 123, 50, 135, 62),
          at('B', 200, 100, 208, 112),
          at('24', 208, 100, 222, 112),
          at('B30', 240, 100, 262, 112),
          at(' ', 262, 100, 266, 112),
          at('W2430', 240, 114, 280, 126),
          { ...at("11'", 500, 300, 512, 330), up: true },
          { ...at('4"', 500, 280, 512, 297), up: true },
        ],
        1000,
        500,
      ),
    ).toEqual([
      { text: '13\' 6"', bbox_2d: [100, 100, 135, 124] },
      { text: 'B24', bbox_2d: [200, 200, 222, 224] },
      { text: 'B30', bbox_2d: [240, 200, 262, 224] },
      { text: 'W2430', bbox_2d: [240, 228, 280, 252] },
      { text: '11\' 4"', bbox_2d: [500, 560, 512, 660] },
    ]);
    const find = (code) => [lineCraftItems().find((i) => i.code === code) ?? null, null],
      said = (...all) => all.map((text) => ({ text }));
    expect(enough(said('B24', 'SB36', 'W2430'), find)).toBe(true);
    expect(enough(said('Scanned with a phone', 'B24', 'page 1 of 2'), find)).toBe(false);
  });
  it('finds no room on a page without one', () => {
    expect(() => plan({ room: [0, 0, 0, 0], texts: [], boxes: [] })).toThrow('No walls');
    expect(() => plan({})).toThrow('No walls');
  });
  it('never breaks on a strange answer, and never drops a text without a word', async () => {
    const box = fc.array(fc.integer({ min: -50, max: 1100 }), { minLength: 4, maxLength: 4 }),
      text = fc.oneof(
        fc.constantFrom(
          'B24',
          'W2430',
          'LSB36',
          'DW',
          'B31',
          `9'`,
          '24"',
          'window 30',
          'door',
          'x',
        ),
        fc.string({ maxLength: 20 }),
      ),
      mark = fc.record({ text, bbox_2d: box });
    await fc.assert(
      fc.property(
        fc.array(mark, { maxLength: 12 }),
        fc.array(mark, { maxLength: 12 }),
        (texts, boxes) => {
          const p = plan({ room, texts, boxes }),
            all = JSON.stringify([p.items, p.openings, p.notes, p.doubts, p.ceiling, p.walls]);
          for (const t of texts)
            if (['B24', 'LSB36', 'B31', 'W2430'].includes(t.text)) expect(all).toContain(t.text);
          for (const i of p.items) expect([...'ABCD', 'I1']).toContain(i.wall);
        },
      ),
    );
  });
});
