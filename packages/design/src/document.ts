import type { Catalog } from '@studio/catalog';
import { inches, type Length } from '@studio/units';

export const WALLS = ['north', 'east', 'south', 'west'] as const;
export type Wall = (typeof WALLS)[number];

export interface Room {
  /** Inside dimension along the north and south walls. */
  readonly width: Length;
  /** Inside dimension along the east and west walls. */
  readonly depth: Length;
  readonly height: Length;
}

export interface Placement {
  readonly id: string;
  readonly sku: string;
  readonly wall: Wall;
  /** Distance from the wall's left end, as seen by someone in the room facing that wall. */
  readonly offset: Length;
}

/** Everything that is saved. Derived data (geometry, issues, prices) is never stored here. */
export interface DesignDocument {
  readonly name: string;
  readonly catalogId: string;
  readonly doorStyleId: string;
  readonly finishId: string;
  readonly room: Room;
  readonly placements: readonly Placement[];
}

export function createDocument(catalog: Catalog, name: string): DesignDocument {
  const [doorStyle] = catalog.doorStyles;
  const [finish] = catalog.finishes;
  if (!doorStyle || !finish) throw new Error('Catalog has no door styles or finishes');
  return {
    name,
    catalogId: catalog.id,
    doorStyleId: doorStyle.id,
    finishId: finish.id,
    room: { width: inches(144), depth: inches(120), height: inches(96) },
    placements: [],
  };
}
