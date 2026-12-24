import { sampleCatalog } from '@studio/catalog';
import { createDocument, type DesignDocument } from '@studio/design';
import { inches, percent } from '@studio/units';
import { describe, expect, it } from 'vitest';
import { createQuote } from './index';

function design(skus: readonly string[], doorStyleId = 'slab'): DesignDocument {
  return {
    ...createDocument(sampleCatalog, 'Test'),
    doorStyleId,
    placements: skus.map((sku, index) => ({
      id: String(index),
      sku,
      wall: 'north',
      offset: inches(index * 36),
    })),
  };
}

describe('createQuote', () => {
  it('groups equal cabinets and adds tax', () => {
    const quote = createQuote(design(['B24', 'W3030', 'B24']), sampleCatalog, percent(8.25));
    expect(quote.lines).toEqual([
      { sku: 'B24', description: 'Base 24"', quantity: 2, unitPrice: 42000, total: 84000 },
      { sku: 'W3030', description: 'Wall 30" x 30"', quantity: 1, unitPrice: 33500, total: 33500 },
    ]);
    // 1175.00 * 8.25% = 96.9375
    expect(quote).toMatchObject({ subtotal: 117_500, tax: 9_694, total: 127_194 });
  });

  it('applies the door style upcharge', () => {
    const quote = createQuote(design(['B24'], 'shaker'), sampleCatalog, percent(0));
    expect(quote.total).toBe(47_250);
  });

  it('is zero for an empty design', () => {
    expect(createQuote(design([]), sampleCatalog, percent(10))).toMatchObject({ total: 0 });
  });

  it('reports products it cannot price instead of hiding them', () => {
    const quote = createQuote(design(['B24', 'GONE']), sampleCatalog, percent(0));
    expect(quote.unpricedSkus).toEqual(['GONE']);
    expect(quote.subtotal).toBe(42_000);
  });

  it('fails on an unknown door style', () => {
    expect(() => createQuote(design([], 'nope'), sampleCatalog, percent(0))).toThrow(/door style/);
  });
});
