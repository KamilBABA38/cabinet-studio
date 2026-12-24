import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import * as G from './geometry.js';
import { lineCraftItems } from './linecraft.js';
import { buildPlan, markKey } from './planbuild.js';
import { checkReading } from './planread.js';
import { answer, island, item, opening, size, wall } from './plan.fixture.js';

const items = lineCraftItems(),
  app = (code, type, w, h, d) => ({ code, name: `${type} ${w}"`, type, w, h, d, src: 'app' }),
  kit = {
    items,
    appliances: [
      app('RANGE30', 'range', 30, 36, 26),
      app('RANGE36', 'range', 36, 36, 26),
      app('DW24', 'dish', 24, 34.5, 24),
      app('REF36', 'fridge', 36, 70, 30),
      app('HOOD30', 'hood', 30, 30, 20),
      app('HOOD36', 'hood', 36, 30, 20),
      app('OTR30', 'micro', 30, 16.5, 16),
    ],
    openings: ['window', 'door', 'opening'].map((type) => ({ type, src: 'open' })),
    find: (code) => {
      const q = code.toUpperCase().replace(/[^A-Z0-9]/g, ''),
        by = (t) => items.find((i) => i.code.replace(/[^A-Z0-9]/g, '') === t),
        s = q.match(/^(SW|SD|SG|SE)(.+)$/);
      return by(q) ? [by(q), null] : s && by(s[2]) ? [by(s[2]), s[1]] : [null, null];
    },
    size: (c) =>
      c.type === 'filler' && c.d < 1 ? { w: c.w, h: 34.5, d: 24 } : { w: c.w, h: c.h, d: c.d },
    fmt: (v) => `${Math.round(v * 16) / 16}"`,
  },
  build = (a) => buildPlan(checkReading(answer(a), 9), kit),
  asks = (b, at) => b.marks.filter((m) => m.level === 'ask' && (!at || m.at === at)),
  checks = (b, at) => b.marks.filter((m) => m.level === 'check' && (!at || m.at === at)),
  says = (list) => list.map((m) => m.text).join('\n'),
  rect = (w = 150, d = 120) => [wall('A', w), wall('B', d), wall('C', w), wall('D', d)],
  where = (b, ref) => {
    const i = b.items.find((q) => q.ref === ref);
    return i && [i.c.code, +i.x.toFixed(3), +i.y.toFixed(3), i.rot];
  };

describe('the room', () => {
  it('makes a rectangle without corners to keep, like a new project', () => {
    const b = build({ walls: rect(), ceiling: size(102) });
    expect(b.room).toEqual({ w: 150, d: 120, h: 102, top: 84 });
    expect(b.marks).toEqual([]);
  });
  it('makes an L-shape', () => {
    const b = build({
      walls: [
        wall('A', 200),
        wall('B', 80),
        wall('C', 90),
        wall('D', 70, { corner: 270 }),
        wall('E', 110),
        wall('F', 150),
      ].map((w, k) => ({ ...w, corner: k === 2 ? 270 : 90 })),
    });
    expect(b.room.pts).toEqual([
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 80 },
      { x: 110, y: 80 },
      { x: 110, y: 150 },
      { x: 0, y: 150 },
    ]);
    expect([b.room.w, b.room.d]).toEqual([200, 150]);
    expect(b.marks).toEqual([]);
  });
  it('makes an angled wall and puts cabinets on it', () => {
    const b = build({
      walls: [
        wall('A', 120, { corner: 135 }),
        wall('B', null, { corner: 135 }),
        wall('C', 100),
        wall('D', 160),
        wall('E', 140),
      ],
      items: [item({ wall: 'B', code: 'B24', from: size(10) })],
    });
    expect(b.lengths[1]).toBeCloseTo(40 * Math.SQRT2);
    expect(says(checks(b, 'wall:1'))).toMatch(/other walls make it 56.56/);
    expect(asks(b)).toEqual([]);
    expect(where(b, 'item:0')[3]).toBeCloseTo(45);
  });
  it('works out up to two missing lengths and says so', () => {
    const b = build({ walls: [wall('A', 150), wall('B', 120), wall('C', null), wall('D', null)] });
    expect(b.room).toMatchObject({ w: 150, d: 120 });
    expect(asks(b)).toEqual([]);
    expect(checks(b).map((m) => m.at)).toEqual(['wall:2', 'wall:3']);
  });
  it('asks before it uses a length that is only measured from the drawing', () => {
    const b = build({
      walls: [
        wall('A', 150, { drawn: 300 }),
        wall('B', null, { drawn: 240 }),
        wall('C', null, { drawn: 300 }),
        wall('D', null, { drawn: 241 }),
      ],
    });
    expect(b.room).toMatchObject({ w: 150 });
    expect(asks(b)).toHaveLength(1);
    expect(asks(b)[0].fix.value).toBeGreaterThan(119);
    expect(asks(b)[0].text).toMatch(/From the drawing it is about/);
  });
  it('asks for one known size when the plan has none', () => {
    const w = (id, drawn) => wall(id, null, { drawn }),
      b = build({ walls: [w('A', 30), w('B', 20), w('C', 30), w('D', 20)] });
    expect(b.room).toBeNull();
    expect(says(asks(b))).toMatch(/Type one length that you know/);
  });
  it('asks when the sizes on the plan do not fit together', () => {
    const b = build({ walls: [wall('A', 150), wall('B', 120), wall('C', 140), wall('D', 120)] });
    expect(says(asks(b, 'room'))).toMatch(/wall A = 150", but wall C across = 140"/);
    expect(b.room).not.toBeNull();
  });
  it('closes a small gap and says which wall changed', () => {
    const b = build({ walls: [wall('A', 150), wall('B', 120), wall('C', 149.5), wall('D', 120)] });
    expect(asks(b)).toEqual([]);
    expect(says(checks(b, 'room'))).toMatch(/wall C is now 150"/);
    expect(b.room).toMatchObject({ w: 150, d: 120 });
  });
  it('asks when the corners cannot make a room', () => {
    const b = build({ walls: rect().map((w, k) => (k ? w : { ...w, corner: 120 })) });
    expect(b.room).toBeNull();
    expect(says(asks(b))).toMatch(/add up to 390°, but a room with 4 walls needs 360°/);
  });
  it('asks when walls run through each other', () => {
    const b = build({
      closed: false,
      walls: [wall('A', 100), wall('B', 50), wall('C', 60), wall('D', 90), wall('E', 20)],
    });
    expect(b.room).toBeNull();
    expect(asks(b, 'room')).toHaveLength(1);
  });
  it('keeps the open sides of a kitchen with one, two or three walls open', () => {
    for (const n of [1, 2, 3]) {
      const b = build({ closed: false, walls: rect().slice(0, n) }),
        f = G.faces({ room: b.room, walls: [] });
      expect(f.filter((q) => !q.open).map((q) => q.len)).toEqual([150, 120, 150].slice(0, n));
      expect(asks(b)).toEqual([]);
    }
  });
  it('uses 96" for a missing ceiling height and marks it', () => {
    const b = build({ walls: rect(), ceiling: size(null) });
    expect(b.room.h).toBe(96);
    expect(checks(b, 'ceiling')).toHaveLength(1);
  });
  it('gives back every readable room as it was drawn', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 30, max: 400 }),
        fc.integer({ min: 30, max: 400 }),
        fc.integer({ min: 5, max: 25 }),
        fc.integer({ min: 5, max: 25 }),
        (w, d, a, b) => {
          /* a corner is cut out at the bottom right */
          const r = build({
            walls: [
              wall('A', w),
              wall('B', d - a),
              wall('C', b, { corner: 270 }),
              wall('D', a),
              wall('E', w - b),
              wall('F', d),
            ],
          });
          expect(r.marks).toEqual([]);
          expect(G.faces({ room: r.room, walls: [] }).map((f) => +f.len.toFixed(3))).toEqual([
            w,
            d - a,
            b,
            a,
            w - b,
            d,
          ]);
        },
      ),
    );
  });
});

describe('cabinets and appliances', () => {
  it('puts a row in its order against the wall', () => {
    const b = build({
      walls: rect(),
      items: [
        item({ code: 'B24', from: size(0) }),
        item({ code: 'SB36', kind: 'sink', place: 0.3 }),
        item({ kind: 'dish', width: size(24), place: 0.5 }),
      ],
    });
    expect(where(b, 'item:0')).toEqual(['B24', 12, 12, 0]);
    expect(where(b, 'item:1')).toEqual(['SB36', 42, 12, 0]);
    expect(where(b, 'item:2')).toEqual(['DW24', 72, 12, 0]);
    expect(b.marks).toEqual([]);
  });
  it('turns cabinets on the other walls into the room', () => {
    const b = build({
      walls: rect(),
      items: ['B', 'C', 'D'].map((w) => item({ wall: w, code: 'B24', from: size(30) })),
    });
    expect(where(b, 'item:0')).toEqual(['B24', 138, 42, 90]);
    expect(where(b, 'item:1')).toEqual(['B24', 108, 108, 180]);
    expect(where(b, 'item:2')).toEqual(['B24', 12, 78, 270]);
  });
  it('puts a corner cabinet in the corner and starts the next wall beside it', () => {
    for (const at of [
      { wall: 'B', place: 0.1 },
      { wall: 'A', place: 0.9 },
    ]) {
      const b = build({
        walls: rect(),
        items: [
          item({ code: 'B24', from: size(0) }),
          item({ code: 'LSB36', kind: 'corner', ...at }),
          item({ wall: 'B', code: 'B30', place: 0.4 }),
        ],
      });
      expect(where(b, 'item:1')).toEqual(['LSB36', 132, 18, 90]);
      expect(where(b, 'item:2')).toEqual(['B30', 138, 51, 90]);
    }
  });
  it('starts after the depth of the cabinets on the wall before it', () => {
    const b = build({
      walls: rect(),
      items: [item({ code: 'B36', from: size(114) }), item({ wall: 'B', code: 'B30', place: 0.2 })],
    });
    expect(where(b, 'item:1')).toEqual(['B30', 138, 39, 90]);
  });
  it('sets the height of the wall cabinets and hangs the hood over the range', () => {
    const b = build({
      walls: rect(200),
      items: [
        item({ kind: 'range', width: size(36), from: size(60) }),
        item({ row: 'upper', kind: 'wall', code: 'W3042', from: size(30) }),
        item({ row: 'upper', kind: 'hood', width: size(36) }),
      ],
    });
    expect(b.room.top).toBe(96);
    expect(where(b, 'item:2')).toEqual(['HOOD36', 78, 10, 0]);
  });
  it('does not hang wall cabinets into a pantry', () => {
    const b = build({
      walls: rect(),
      items: [
        item({ kind: 'tall', code: 'PC2484', from: size(0) }),
        item({ row: 'upper', kind: 'wall', code: 'W3030' }),
      ],
    });
    expect(where(b, 'item:1').slice(0, 2)).toEqual(['W3030', 39]);
    expect(checks(b, 'item:1')).toHaveLength(1);
  });
  it('takes the nearest cabinet for an unknown code and always says so', () => {
    const b = build({
      walls: rect(),
      items: [
        item({ code: 'B25', width: size(25), from: size(0) }),
        item({ row: 'upper', kind: 'wall', code: 'W3339', width: size(33), height: size(39) }),
      ],
    });
    expect(b.placed['item:0'].code).toBe('B24');
    expect(says(checks(b, 'item:0'))).toBe(
      'B25 is not in the catalog. The nearest is B24, 24" wide instead of 25".',
    );
    expect(says(checks(b, 'item:1'))).toMatch(/W3339 is not in the catalog.*high instead of 39"/);
  });
  it('says so when a code and a written width differ', () => {
    const b = build({ walls: rect(), items: [item({ code: 'B24', width: size(27) })] });
    expect(says(checks(b, 'item:0'))).toMatch(/B24 is 24" wide, but 27" was read/);
  });
  it('takes the door style from the code', () => {
    const one = build({ walls: rect(), items: [item({ code: 'SG-B24' })] });
    expect([one.color, one.items[0].over.color]).toEqual(['SG', undefined]);
    const two = build({
      walls: rect(),
      items: [item({ code: 'SG-B24' }), item({ code: 'SW-B24' })],
    });
    expect([two.color, ...two.items.map((i) => i.over.color)]).toEqual([null, 'SG', 'SW']);
  });
  it('asks about what it cannot know', () => {
    const b = build({
      walls: rect(),
      items: [
        item({ code: '', width: size(null) }),
        item({ wall: 'Z', code: 'B24' }),
        item({ kind: 'other', code: 'QQ7', label: 'Beam?' }),
      ],
    });
    expect(asks(b).map((m) => m.at)).toEqual(['item:0', 'item:2', 'item:1']);
    expect(b.items).toEqual([]);
  });
  it('says what it leaves out', () => {
    const b = build({
      walls: rect(),
      items: [item({ kind: 'other', label: 'Bench' }), item({ kind: 'other', code: 'TK8' })],
      islands: [island('I', { width: size(72), depth: size(36) })],
    });
    expect(checks(b, 'item:0')).toHaveLength(1);
    expect(says(checks(b, 'item:1'))).toMatch(/TK8 is not a cabinet/);
    expect(says(checks(b, 'island:0'))).toMatch(/not built/);
  });
  it('says when a row is longer than its wall', () => {
    const b = build({
      walls: rect(60),
      items: [item({ code: 'B36', from: size(0) }), item({ code: 'B36', from: size(36) })],
    });
    expect(says(checks(b, 'wall:0'))).toMatch(/need 72", but the wall is 60" long/);
  });
  it('puts an island where the sizes say, with its fronts to the right side', () => {
    const b = build({
      walls: rect(200, 200),
      islands: [island('I', { left: size(60), back: size(80), front: 'up' })],
      items: [item({ wall: 'I', code: 'B36' }), item({ wall: 'I', code: 'B24' })],
    });
    expect(where(b, 'item:0')).toEqual(['B36', 102, 92, 180]);
    expect(where(b, 'item:1')).toEqual(['B24', 72, 92, 180]);
    expect(b.marks).toEqual([]);
  });
});

describe('windows, doors and notes', () => {
  it('puts them in the wall', () => {
    const b = build({
      walls: rect(),
      openings: [
        opening('window', { from: size(50), sill: size(42), height: size(40) }),
        opening('door', { wall: 'C', width: size(32), height: size(80), from: size(10) }),
      ],
    });
    expect(where(b, 'open:0')).toEqual(['WIN36', 68, -2.25, 0]);
    expect(b.items[0]).toMatchObject({ z: 42, c: { h: 40, d: 4.5, name: 'Window' } });
    expect(where(b, 'open:1')).toEqual(['DOOR32', 124, 122.25, 180]);
    expect(b.marks).toEqual([]);
  });
  it('asks for a missing width and marks every other guess', () => {
    const b = build({
      walls: rect(),
      openings: [opening('window', { width: size(null), height: size(null), sill: size(null) })],
    });
    expect(asks(b, 'open:0')).toHaveLength(1);
    expect(checks(b, 'open:0')).toHaveLength(3);
  });
  it('puts the notes under the plan and leaves out the ones not wanted', () => {
    const r = checkReading(
      answer({
        walls: rect(),
        notes: [
          { text: 'Gas line stays', page: 1 },
          { text: 'x', page: 1 },
        ],
      }),
    );
    r.notes[1].use = false;
    expect(buildPlan(r, kit).notes).toMatchObject([{ k: 'note', t: 'Gas line stays', y: 162 }]);
  });
});

describe('remarks', () => {
  it('shows doubts, unsure sizes, and sizes that differ from what is written', () => {
    const b = build({
      walls: [
        wall('A', 144, { length: size(144, '12') }),
        wall('B', 120, { length: size(120, '10?', false) }),
        wall('C', 144, { length: size(144, `11'`) }),
        wall('D', 120),
      ],
      doubts: [{ text: 'Page 2 shows another sink.', page: 2 }],
    });
    expect(b.marks.map((m) => [m.at, m.level])).toEqual([
      ['doubt:0', 'check'],
      ['wall:0', 'check'],
      ['wall:1', 'check'],
      ['wall:2', 'check'],
    ]);
    expect(says(checks(b, 'wall:0'))).toMatch(/"12" is taken as 12 feet/);
    expect(says(checks(b, 'wall:2'))).toMatch(/"11'" is written, but 144" was read/);
  });
  it('remembers what the user has checked, until it changes', () => {
    const r = checkReading(answer({ walls: rect(), ceiling: size(96, '96', false) })),
      [m] = buildPlan(r, kit).marks;
    r.ok = { [markKey(m)]: true };
    expect(buildPlan(r, kit).marks[0].ok).toBe(true);
    r.ceiling.value = 97;
    expect(buildPlan(r, kit).marks[0].ok).toBeUndefined();
  });
});

it('never breaks, never places a cabinet without a room, and never guesses in silence', async () => {
  const num = fc.option(fc.integer({ min: -20, max: 400 }), { nil: null }),
    sz = fc.record({ value: num, written: fc.string({ maxLength: 6 }), sure: fc.boolean() }),
    share = fc.option(fc.double({ min: -0.2, max: 1.2, noNaN: true }), { nil: null }),
    id = fc.constantFrom('A', 'B', 'C', 'D', 'I', '?'),
    walls = fc.array(
      fc.record({
        id,
        length: sz,
        drawn: num,
        corner: fc.constantFrom(90, 90, 90, 90, 135, 270, 45, 0, null),
        cornerSure: fc.boolean(),
        open: fc.boolean(),
        page: fc.integer({ min: -1, max: 3 }),
      }),
      { minLength: 1, maxLength: 7 },
    ),
    thing = fc.record({
      kind: fc.constantFrom('base', 'sink', 'corner', 'wall', 'filler', 'vanity', 'hood', 'other'),
      row: fc.constantFrom('floor', 'upper'),
      wall: id,
      code: fc.constantFrom('', 'B24', 'LSB36', 'W3030', 'NOPE', 'TK8', 'SG-DB18-3'),
      label: fc.string(),
      width: sz,
      height: sz,
      depth: sz,
      from: sz,
      place: share,
      hinge: fc.constantFrom('left', 'right', 'none'),
      page: fc.integer(),
      sure: fc.boolean(),
    });
  await fc.assert(
    fc.property(walls, fc.array(thing, { maxLength: 8 }), fc.boolean(), (w, things, closed) => {
      const b = build({ walls: w, items: things, closed, islands: [island('I')] });
      if (!b.room) expect(asks(b).length).toBeGreaterThan(0);
      if (!b.room) expect(b.items).toEqual([]);
      for (const i of b.items)
        for (const v of [i.x, i.y, i.rot, i.c.w, i.c.h, i.c.d])
          expect(v).toSatisfy(Number.isFinite);
      /* everything that was read is either placed or has a remark */
      things.forEach((t, k) => {
        const ref = `item:${k}`;
        if (b.room && !b.placed[ref]) expect(b.marks.some((m) => m.at === ref)).toBe(true);
      });
    }),
    { numRuns: 500 },
  );
});
