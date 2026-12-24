import type { Catalog } from '@studio/catalog';
import { deserializeDesign, serializeDesign, type DesignDocument } from '@studio/design';

export function downloadDesign(design: DesignDocument): void {
  const url = URL.createObjectURL(
    new Blob([serializeDesign(design)], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'design.cabinet.json';
  link.click();
  URL.revokeObjectURL(url);
}

/** Reads a design and checks that this catalog can show and price it. Throws when it cannot. */
export function readDesign(text: string, catalog: Catalog): DesignDocument {
  const design = deserializeDesign(text);
  const isCompatible =
    design.catalogId === catalog.id &&
    catalog.doorStyles.some(({ id }) => id === design.doorStyleId) &&
    catalog.finishes.some(({ id }) => id === design.finishId);
  if (!isCompatible) throw new Error('The design refers to a different catalog');
  return design;
}
