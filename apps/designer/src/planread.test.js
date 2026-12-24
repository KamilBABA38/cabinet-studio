import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { answer, island, item, opening, size, wall } from './plan.fixture.js';
import { PlanError, SCHEMA, checkReading, inches, misfit } from './planread.js';

const good = () =>
  answer({
    name: 'Smith kitchen',
    walls: [wall('A', 150), wall('B', 120), wall('C', 150), wall('D', 120)],
    openings: [opening('window')],
    islands: [island('I')],
    items: [item({ code: 'B24' })],
    notes: [{ text: 'Gas line stays', page: 1 }],
  });

describe('sizes written by hand', () => {
  it.each([
    [`12'-6 1/2"`, 150.5, false],
    [`12' 6-1/2"`, 150.5, false],
    [`12’6”`, 150, false],
    [`12ft 6in`, 150, false],
    ['12 feet', 144, false],
    [`10' 11/16"`, 120.6875, false],
    [`7.5'`, 90, false],
    ['150"', 150, false],
    [`150''`, 150, false],
    ['34 1/2', 34.5, true],
    ['34-1/2"', 34.5, false],
    ['1/2"', 0.5, false],
    ['34.5 in.', 34.5, false],
    ['12', 12, true],
  ])('reads %s', (t, v, bare) => expect(inches(t)).toEqual({ in: v, bare }));
  it.each(['', '"', 'abc', '12 x 30', `12'-14"`, '3/0', '5/4', '24"±', `12'"`])(
    'does not guess at %s',
    (t) => expect(inches(t)).toBeNull(),
  );
});

describe('the check of an answer', () => {
  it('accepts the shape that was asked for', () => {
    expect(misfit(good())).toBeNull();
    expect(checkReading(good()).name).toBe('Smith kitchen');
  });
  it('names the place of a mistake', () => {
    const a = good();
    a.items[0].kind = 'spaceship';
    expect(misfit(a)).toBe('plan.items[0].kind');
    a.items[0] = { ...item(), price: 3 };
    expect(misfit(a)).toBe('plan.items[0].price');
    delete a.walls[1].length;
    expect(misfit(a)).toBe('plan.walls[1].length');
  });
  it('refuses nonsense', async () => {
    const no = (v) => void expect(() => checkReading(v)).toThrow(PlanError);
    [null, undefined, 'walls', 7, [], {}, { ...good(), walls: null }, answer()].forEach(no);
    no({ ...good(), walls: Array.from({ length: 41 }, () => wall('A', 10)) });
    await fc.assert(fc.property(fc.anything(), no));
  });
  it('uses only parts of JSON Schema that the service knows', () => {
    const walk = (s) => {
      expect(
        Object.keys(s).filter(
          (k) =>
            !/^(type|properties|required|additionalProperties|items|enum|\$ref|\$defs)$/.test(k),
        ),
      ).toEqual([]);
      for (const v of Object.values({ ...s.properties, ...s.$defs })) walk(v);
      if (s.items) walk(s.items);
    };
    walk(SCHEMA);
  });
  it('takes out sizes that cannot be right, and says so', () => {
    const a = good();
    a.walls[0].length = size(90000, `7500'`);
    a.openings[0].width = size(-3);
    a.ceiling = size(12, '12');
    const r = checkReading(a);
    expect([r.walls[0].length.value, r.openings[0].width.value, r.ceiling.value]).toEqual([
      null,
      null,
      null,
    ]);
    expect(r.doubts).toHaveLength(3);
  });
  it('replaces a corner that cannot be right by 90° and says so', () => {
    const a = good();
    a.walls[0].corner = 0;
    const r = checkReading(a);
    expect(r.walls[0]).toMatchObject({ corner: 90, cornerSure: false });
    expect(r.doubts).toHaveLength(1);
  });
  it('keeps names apart, cleans texts, and keeps pages in range', () => {
    const a = good();
    a.walls[1].id = 'A';
    a.walls[2].id = '';
    a.walls[3].page = 99;
    a.notes[0].text = `a\u0000\u202e  b${'x'.repeat(900)}`;
    const r = checkReading(a, 2);
    expect(r.walls.map((w) => w.id)).toEqual(['A', 'A*', 'W3', 'D']);
    expect(r.walls[3].page).toBe(2);
    expect(r.notes[0].text).toMatch(/^a b/);
    expect(r.notes[0].text).toHaveLength(300);
  });
});
