import { findProduct, type Catalog, type Product } from '@studio/catalog';
import { ZERO_LENGTH, type Length } from '@studio/units';
import type { DesignDocument, Placement, Wall } from './document';
import { boxesOverlap, boxFitsRoom, endOffsetAlongWall, placementBox, type Box } from './geometry';

export interface PlacedCabinet {
  readonly placement: Placement;
  readonly product: Product;
  readonly box: Box;
}

export type LayoutIssue =
  | { readonly code: 'unknown-product'; readonly placementId: string }
  | { readonly code: 'outside-room'; readonly placementId: string }
  | { readonly code: 'overlap'; readonly placementId: string; readonly otherId: string };

/** Resolves placements against the catalog. Unknown products are left out; see `findIssues`. */
export function placedCabinets(document: DesignDocument, catalog: Catalog): PlacedCabinet[] {
  return document.placements.flatMap((placement) => {
    const product = findProduct(catalog, placement.sku);
    return product
      ? [{ placement, product, box: placementBox(document.room, placement, product) }]
      : [];
  });
}

export function findIssues(document: DesignDocument, catalog: Catalog): LayoutIssue[] {
  const unknown = document.placements
    .filter((placement) => !findProduct(catalog, placement.sku))
    .map((placement): LayoutIssue => ({ code: 'unknown-product', placementId: placement.id }));

  const cabinets = placedCabinets(document, catalog);
  const geometric = cabinets.flatMap(({ placement, box }, index): LayoutIssue[] => [
    ...(boxFitsRoom(document.room, box)
      ? []
      : [{ code: 'outside-room' as const, placementId: placement.id }]),
    ...cabinets
      .slice(index + 1)
      .filter((other) => boxesOverlap(box, other.box))
      .map((other) => ({
        code: 'overlap' as const,
        placementId: placement.id,
        otherId: other.placement.id,
      })),
  ]);

  return [...unknown, ...geometric];
}

/**
 * Finds the leftmost offset on a wall where the product fits without touching anything else's
 * volume, or `undefined` when the wall is full.
 *
 * The leftmost free position is always at the wall's end or against the far side of another
 * cabinet, so checking just those candidates is exhaustive.
 */
export function findFreeOffset(
  document: DesignDocument,
  catalog: Catalog,
  product: Product,
  wall: Wall,
): Length | undefined {
  const { room } = document;
  const obstacles = placedCabinets(document, catalog).map((cabinet) => cabinet.box);

  return [ZERO_LENGTH, ...obstacles.map((box) => endOffsetAlongWall(room, wall, box))]
    .sort((a, b) => a - b)
    .find((offset) => {
      const box = placementBox(room, { wall, offset }, product);
      return boxFitsRoom(room, box) && !obstacles.some((other) => boxesOverlap(box, other));
    });
}
