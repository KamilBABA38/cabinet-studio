import { describe, expect, it } from 'vitest';
import { accessoryText, orderList } from './orderlist.js';

const cabinet = (n, code, more = {}) => ({
  n,
  code,
  name: 'Base cabinet',
  style: 'White',
  size: [24, 34.5, 24],
  hinge: '',
  note: '',
  acc: [],
  ...more,
});
const part = (code, qty, more = {}) => ({
  code,
  name: code,
  style: 'White',
  qty,
  nums: [],
  stock: false,
  ...more,
});

describe('order list', () => {
  it('puts equal cabinets on one row and keeps their numbers', () => {
    const { cabinets } = orderList([cabinet(1, 'B24'), cabinet(2, 'SB36'), cabinet(3, 'B24')], []);
    expect(cabinets.map((r) => [r.code, r.nums, r.qty])).toEqual([
      ['B24', [1, 3], 2],
      ['SB36', [2], 1],
    ]);
  });

  it.each([
    ['hinge side', { hinge: 'Right' }],
    ['door style', { style: 'Evergreen' }],
    ['note', { note: 'Remove the back' }],
    ['accessories', { acc: [{ code: 'ROT24', q: 1 }] }],
    ['size', { size: [23, 34.5, 24] }],
  ])('keeps cabinets apart when the %s differs', (_, more) => {
    const { cabinets } = orderList([cabinet(1, 'B24'), cabinet(2, 'B24', more)], []);
    expect(cabinets.map((r) => r.qty)).toEqual([1, 1]);
  });

  it('does not care in which order accessories were put in a cabinet', () => {
    const a = { code: 'ROT24', q: 2 },
      b = { code: 'TCO18-2', q: 1 };
    const { cabinets } = orderList(
      [cabinet(1, 'B24', { acc: [a, b] }), cabinet(2, 'B24', { acc: [b, a] })],
      [],
    );
    expect(cabinets).toHaveLength(1);
    expect(accessoryText(cabinets[0].acc)).toBe('2 × ROT24, 1 × TCO18-2');
  });

  it('adds up parts with the same code', () => {
    const { parts } = orderList(
      [],
      [part('CM', 2, { stock: true }), part('ROT24', 1, { nums: [4] }), part('CM', 1)],
    );
    expect(parts.map((r) => [r.code, r.qty, r.stock])).toEqual([
      ['CM', 3, true],
      ['ROT24', 1, false],
    ]);
  });

  it('keeps the same part in two door styles apart', () => {
    const { parts } = orderList([], [part('TK8', 2), part('TK8', 1, { style: 'Evergreen' })]);
    expect(parts.map((r) => [r.code, r.style, r.qty])).toEqual([
      ['TK8', 'White', 2],
      ['TK8', 'Evergreen', 1],
    ]);
  });

  it('drops every price that its input carries', () => {
    const money = { price: 777, list: 777, unit: 777, total: 777, cu: 777, key: 'B24|777|' };
    const list = orderList(
      [
        cabinet(1, 'B24', { ...money, acc: [{ code: 'ROT24', q: 1, ...money }] }),
        cabinet(2, 'B24'),
      ],
      [part('CM', 2, money)],
    );
    expect(JSON.stringify(list)).not.toContain('777');
    // Two different price overrides must not show as two rows either.
    expect(orderList([cabinet(1, 'B24', money), cabinet(2, 'B24')], []).cabinets).toHaveLength(1);
  });
});
