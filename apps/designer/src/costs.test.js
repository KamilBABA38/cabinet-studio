import { describe, expect, it } from 'vitest';
import { amount, readCosts, splitCosts } from './costs.js';

describe('own costs on the quote', () => {
  it('reads amounts as people type them', () => {
    expect(['800', '$1,250.50', ' 12.345 ', '-200', '', 'abc', '1e99', '-0'].map(amount)).toEqual([
      800, 1250.5, 12.35, -200, 0, 0, 0, 0,
    ]);
  });
  it('separates costs with and without tax, and leaves out empty lines', () => {
    const r = splitCosts([
      { id: 'a', text: 'Plumber', amt: 0.1, tax: false },
      { id: 'b', text: ' ', amt: 0.2, tax: false },
      { id: 'c', text: 'Handles', amt: 90, tax: true },
      { id: 'd', text: 'Nothing yet', amt: 0, tax: true },
    ]);
    expect(r.free.map((c) => c.text)).toEqual(['Plumber', 'Other']);
    expect([r.freeSum, r.taxedSum]).toEqual([0.3, 90]);
    expect(r.taxed).toHaveLength(1);
  });
  it('has nothing in a project from before', () => {
    expect(splitCosts(undefined)).toEqual({ taxed: [], free: [], taxedSum: 0, freeSum: 0 });
  });
  it('opens damaged files', () => {
    let n = 0;
    const newId = () => 'n' + ++n;
    expect(readCosts('x', newId)).toEqual([]);
    expect(
      readCosts(
        [null, 5, { id: '"><b>', text: 7, amt: 'x' }, { id: 'a' }, { id: 'a', amt: 5 }],
        newId,
      ),
    ).toEqual([
      { id: 'n1', text: '7', amt: 0, tax: false },
      { id: 'a', text: '', amt: 0, tax: false },
      { id: 'n2', text: '', amt: 5, tax: false },
    ]);
  });
});
