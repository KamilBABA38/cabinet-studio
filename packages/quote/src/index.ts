import { findProduct, type Catalog } from '@studio/catalog';
import type { DesignDocument } from '@studio/design';
import { addMoney, applyRate, multiplyMoney, type Money, type Rate } from '@studio/units';

export interface QuoteLine {
  readonly sku: string;
  readonly description: string;
  readonly quantity: number;
  readonly unitPrice: Money;
  readonly total: Money;
}

export interface Quote {
  readonly lines: readonly QuoteLine[];
  /** Products the catalog does not have. The totals exclude them, so a quote with any is incomplete. */
  readonly unpricedSkus: readonly string[];
  readonly subtotal: Money;
  readonly tax: Money;
  readonly total: Money;
}

/** Prices a design. The door style upcharge is rounded per unit; tax is rounded once, on the subtotal. */
export function createQuote(document: DesignDocument, catalog: Catalog, taxRate: Rate): Quote {
  const doorStyle = catalog.doorStyles.find(({ id }) => id === document.doorStyleId);
  if (!doorStyle) throw new Error(`Catalog has no door style ${document.doorStyleId}`);

  const quantities = new Map<string, number>();
  for (const { sku } of document.placements) {
    quantities.set(sku, (quantities.get(sku) ?? 0) + 1);
  }

  const lines: QuoteLine[] = [];
  const unpricedSkus: string[] = [];
  for (const [sku, quantity] of quantities) {
    const product = findProduct(catalog, sku);
    if (!product) {
      unpricedSkus.push(sku);
      continue;
    }
    const list = product.listPriceCents;
    const unitPrice = addMoney(list, applyRate(list, doorStyle.upchargePercent));
    lines.push({
      sku,
      description: product.name,
      quantity,
      unitPrice,
      total: multiplyMoney(unitPrice, quantity),
    });
  }

  const subtotal = addMoney(...lines.map((line) => line.total));
  const tax = applyRate(subtotal, taxRate);
  return { lines, unpricedSkus, subtotal, tax, total: addMoney(subtotal, tax) };
}
