import { findProduct, sampleCatalog } from '@studio/catalog';
import { createDocument, placementBox, WALLS, type DesignDocument } from '@studio/design';
import { inches, toMetres } from '@studio/units';
import { describe, expect, it } from 'vitest';
import { buildScene, type SceneCabinet, type ScenePart } from './build-scene';

function designWith(sku: string, wall: (typeof WALLS)[number] = 'north'): DesignDocument {
  return {
    ...createDocument(sampleCatalog, 'Test'),
    placements: [{ id: 'a', sku, wall, offset: inches(9) }],
  };
}

function onlyCabinet(design: DesignDocument): SceneCabinet {
  const [cabinet] = buildScene(design, sampleCatalog);
  if (!cabinet) throw new Error('Expected one cabinet');
  return cabinet;
}

/** The part's floor rectangle in room coordinates, after the cabinet's rotation and position. */
function footprint({ position, rotationY }: SceneCabinet, { center, size }: ScenePart) {
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  const corners = [-0.5, 0.5].flatMap((sx) =>
    [-0.5, 0.5].map((sz) => {
      const x = center[0] + sx * size[0];
      const z = center[2] + sz * size[2];
      return [position[0] + x * cos + z * sin, position[2] - x * sin + z * cos] as const;
    }),
  );
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] as const;
}

describe('buildScene', () => {
  it.each(WALLS)('draws a cabinet on the %s wall exactly where the layout puts it', (wall) => {
    const design = designWith('B24', wall);
    const cabinet = onlyCabinet(design);
    const carcass = cabinet.parts.find(({ kind }) => kind === 'carcass');
    const product = findProduct(sampleCatalog, 'B24');
    const [placement] = design.placements;
    if (!carcass || !product || !placement) throw new Error('Incomplete test setup');

    const drawn = footprint(cabinet, carcass);
    const box = placementBox(design.room, placement, product);
    [box.minX, box.maxX, box.minY, box.maxY].forEach((edge, index) => {
      expect(drawn[index]).toBeCloseTo(toMetres(edge), 9);
    });
  });

  it.each([
    ['B24', { front: 3, 'toe-kick': 1, countertop: 1 }],
    ['DB18', { front: 3, 'toe-kick': 1, countertop: 1 }],
    ['W3030', { front: 2 }],
    ['P1884', { front: 1, 'toe-kick': 1 }],
  ])('gives %s the right parts', (sku, expected) => {
    const counts = Object.groupBy(onlyCabinet(designWith(sku)).parts, ({ kind }) => kind);
    expect(Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, v.length]))).toEqual({
      carcass: 1,
      ...expected,
    });
  });

  it('gives every part a positive size', () => {
    for (const { sku } of sampleCatalog.products) {
      for (const { size } of onlyCabinet(designWith(sku)).parts) {
        expect(Math.min(...size)).toBeGreaterThan(0);
      }
    }
  });
});
