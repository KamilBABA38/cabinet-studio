import { inches, percent } from '@studio/units';
import { describe, expect, it } from 'vitest';
import { findProduct, parseCatalog, sampleCatalog } from './index';
import sampleData from './sample-catalog.json';

function catalogWithProduct(overrides: Record<string, unknown>): unknown {
  return { ...sampleData, products: [{ ...sampleData.products[0], ...overrides }] };
}

describe('sample catalog', () => {
  it('converts dimensions and rates to exact units', () => {
    const base = findProduct(sampleCatalog, 'B24');
    expect(base).toMatchObject({ width: inches(24), height: inches(34.5), category: 'base' });
    expect(sampleCatalog.doorStyles[1]?.upchargePercent).toBe(percent(12.5));
  });

  it('does not find unknown products', () => {
    expect(findProduct(sampleCatalog, 'NOPE')).toBeUndefined();
  });
});

describe('parseCatalog', () => {
  it.each([
    ['an unreadable dimension', { width: 'wide' }],
    ['a zero width', { width: '0' }],
    ['a negative price', { listPriceCents: -1 }],
    ['fractional cents', { listPriceCents: 10.5 }],
    ['a misspelled field', { widht: '24' }],
    ['a lowercase sku', { sku: 'b24' }],
  ])('rejects %s', (_name, overrides) => {
    expect(() => parseCatalog(catalogWithProduct(overrides))).toThrow();
  });

  it('rejects duplicate keys and names the duplicate', () => {
    const [first] = sampleData.products;
    expect(() => parseCatalog({ ...sampleData, products: [first, first] })).toThrow(
      /Duplicate: B15/,
    );
  });
});
