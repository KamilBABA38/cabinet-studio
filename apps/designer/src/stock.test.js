import { describe, expect, it } from 'vitest';
import {
  backText,
  nameToKey,
  needs,
  readStock,
  sayShort,
  shortOf,
  shortages,
  stockOf,
} from './stock.js';
import { lineCraftItems } from './linecraft.js';

const NOW = Date.UTC(2026, 11, 24, 18),
  day = (y, m, d) => Date.UTC(y, m - 1, d, 18) / 1000;

describe('the stock of LineCraft', () => {
  it('finds our code and door style in its names', () => {
    for (const [name, key] of [
      ['W3030 Shaker White', 'W3030|SW'],
      ['CM (COVE) Shaker Dove', 'CM|SD'],
      ['TCK15-1 (combination of B15 + TCO15) Shaker Grain', 'TCK15-1|SG'],
      ['TUK (Touch up Kits) Shaker Evergreen', 'TUK|SE'],
      ['RRP9624 1-1/2 Shaker White', 'RRP9624|SW'],
      ['RRP9630-3/4 Shaker White', 'RRP9630-3/4|SW'],
      ['BP9642 1/4 Shaker White', 'BP9642|SW'],
      ['Touch-Up Putty Pen Shaker White', 'PUTTY PEN|SW'],
      ['ROT15', 'ROT15|'],
    ])
      expect(nameToKey(name)).toBe(key);
    const codes = new Set(lineCraftItems().map((i) => i.code));
    for (const code of ['RRP9624', 'BP9642', 'PUTTY PEN', 'TCK15-1', 'CM', 'TUK', 'ROT15'])
      expect(codes.has(code)).toBe(true);
  });
  it('reads quantities and dates, and skips what it does not understand', () => {
    expect(
      readStock([
        ['W3030 Shaker White', 35, 'in_stock', 1798135667],
        ['B42 Shaker White', 0, 'incoming', 1799697316],
        ['W2736 Shaker Dove', 0, 'incoming', 0],
        ['B12 Shaker White', '7', 'in_stock', 0],
        [null, 3],
        'text',
      ]),
    ).toEqual({ 'W3030|SW': [35, 0], 'B42|SW': [0, 1799697316], 'W2736|SD': [0, 0] });
    expect(readStock(undefined)).toEqual({});
  });
  it('compares it with everything a design uses', () => {
    const list = { 'B42|SW': [0, 9], 'W3030|SW': [3, 0], 'W3030|SD': [90, 0], 'ROT15|': [1, 0] },
      need = needs([
        { code: 'B42', style: 'SW', qty: 1 },
        { code: 'W3030', style: 'SW', qty: 2 },
        { code: 'W3030', style: 'SW', qty: 2 },
        { code: 'W3030', style: 'SD', qty: 4 },
        { code: 'ROT15', style: null, qty: 2 },
        { code: 'OWN1', style: 'SW', qty: 5 },
      ]),
      short = shortages(need, list);
    expect([...short.values()]).toEqual([
      { code: 'B42', style: 'SW', need: 1, left: 0, back: 9 },
      { code: 'W3030', style: 'SW', need: 4, left: 3, back: 0 },
      { code: 'ROT15', style: '', need: 2, left: 1, back: 0 },
    ]);
    expect(shortOf(short, 'w3030', 'SW')?.need).toBe(4);
    expect(shortOf(short, 'W3030', 'SD')).toBeNull();
    expect(shortOf(short, 'ROT15', 'SW')?.need).toBe(2);
    expect(stockOf(list, 'ROT15', 'SG')).toEqual([1, 0]);
    expect(stockOf(null, 'ROT15', 'SG')).toBeNull();
  });
  it('says it in plain words, with a date only when there is one', () => {
    const q = { code: 'B42', need: 1, left: 0, back: day(2027, 1, 11) };
    expect(sayShort(q, 'Shaker White', NOW)).toBe(
      'B42 in Shaker White is out of stock at LineCraft. Expected back Jan 11, 2027.',
    );
    expect(sayShort({ ...q, back: 0 }, '', NOW)).toBe(
      'B42 is out of stock at LineCraft. No date yet.',
    );
    expect(sayShort({ ...q, need: 10, left: 8 }, 'Shaker Dove', NOW)).toBe(
      'LineCraft has only 8 of B42 in Shaker Dove. This design uses 10.',
    );
    expect(backText(day(2026, 12, 30), NOW)).toBe('Dec 30');
    expect(backText(day(2026, 12, 1), NOW)).toBe('');
  });
});
