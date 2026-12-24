import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addLengths,
  addMoney,
  applyRate,
  cents,
  formatInches,
  formatUsd,
  inches,
  lengthFromNanometres,
  millimetres,
  multiplyMoney,
  parseLength,
  percent,
  subtractLengths,
  toInches,
  toMetres,
  toMillimetres,
} from './index';

describe('Length', () => {
  it('represents 1/64" and millimetres exactly', () => {
    expect(inches(1 / 64)).toBe(396_875);
    expect(millimetres(32)).toBe(32_000_000);
    expect(toMillimetres(inches(1))).toBe(25.4);
    expect(toMetres(millimetres(1500))).toBe(1.5);
  });

  it('does not accumulate error over long runs', () => {
    const run = Array.from({ length: 1000 }, () => inches(0.1));
    expect(addLengths(...run)).toBe(inches(100));
  });

  it('subtracts', () => {
    expect(subtractLengths(inches(36), inches(1.5))).toBe(inches(34.5));
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 0.5, 2 ** 53])('rejects %s', (value) => {
    expect(() => lengthFromNanometres(value)).toThrow(RangeError);
  });
});

describe('parseLength', () => {
  it.each([
    ['34 1/2', 34.5],
    ['34-1/2"', 34.5],
    ['34.5', 34.5],
    ['.75 in', 0.75],
    ['3/4"', 0.75],
    [`2'`, 24],
    [`2' 10 1/2"`, 34.5],
    [`2'-10 1/2"`, 34.5],
    ['8 ft', 96],
    ['25.4mm', 1],
    ['2.54 cm', 1],
  ])('reads %s', (text, expected) => {
    expect(parseLength(text)).toBe(inches(expected));
  });

  it.each(['', 'abc', '1/0', '12 1/', '-3', '1 2 3', '"', '9'.repeat(30)])('rejects %j', (text) => {
    expect(parseLength(text)).toBeUndefined();
  });

  it('round-trips every 1/64" through formatInches', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 64 * 480 }), (sixtyFourths) => {
        const length = inches(sixtyFourths / 64);
        expect(parseLength(formatInches(length, 64))).toBe(length);
      }),
    );
  });
});

describe('formatInches', () => {
  it.each([
    [34.5, '34 1/2"'],
    [24, '24"'],
    [0.75, '3/4"'],
    [0, '0"'],
    [-1.25, '-1 1/4"'],
    [23.999, '24"'],
    [-0.001, '0"'],
  ])('formats %s', (value, expected) => {
    expect(formatInches(inches(value))).toBe(expected);
  });

  it('stays within half a step of the real value', () => {
    expect(toInches(inches(1 / 3))).toBeCloseTo(1 / 3, 7);
    expect(formatInches(inches(1 / 3), 8)).toBe('3/8"');
  });
});

describe('Money', () => {
  it('adds, multiplies and formats', () => {
    expect(addMoney(cents(1050), cents(250))).toBe(1300);
    expect(multiplyMoney(cents(1999), 3)).toBe(5997);
    expect(formatUsd(cents(123_456))).toBe('$1,234.56');
  });

  it('rounds rates half away from zero', () => {
    expect(applyRate(cents(1000), percent(8.875))).toBe(89);
    expect(applyRate(cents(50), percent(1))).toBe(1);
    expect(applyRate(cents(-50), percent(1))).toBe(-1);
  });

  it('rejects fractions of a cent, fractional quantities and negative rates', () => {
    expect(() => cents(0.5)).toThrow(RangeError);
    expect(() => multiplyMoney(cents(1), 0.5)).toThrow(RangeError);
    expect(() => percent(-1)).toThrow(RangeError);
  });
});
