import { findProduct, sampleCatalog, type Product } from '@studio/catalog';
import { addLengths, inches, ZERO_LENGTH } from '@studio/units';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  createDocument,
  createHistory,
  deserializeDesign,
  findFreeOffset,
  findIssues,
  placementBox,
  pushHistory,
  redo,
  serializeDesign,
  undo,
  WALLS,
  wallLength,
  type DesignDocument,
  type Placement,
  type Wall,
} from './index';

const empty = createDocument(sampleCatalog, 'Test');

function product(sku: string): Product {
  const found = findProduct(sampleCatalog, sku);
  if (!found) throw new Error(`Missing test product ${sku}`);
  return found;
}

function place(id: string, sku: string, wall: Wall, offsetInches: number): Placement {
  return { id, sku, wall, offset: inches(offsetInches) };
}

function withPlacements(...placements: Placement[]): DesignDocument {
  return { ...empty, placements };
}

/** Adds products in order, each on the first free spot of its wall; skips those that do not fit. */
function fill(requests: readonly (readonly [string, Wall])[]): DesignDocument {
  return requests.reduce((document, [sku, wall], index) => {
    const offset = findFreeOffset(document, sampleCatalog, product(sku), wall);
    if (offset === undefined) return document;
    const placement = { id: String(index), sku, wall, offset };
    return applyCommand(document, { type: 'add-placement', placement });
  }, empty);
}

const requests = fc.array(
  fc.tuple(
    fc.constantFrom(...sampleCatalog.products.map(({ sku }) => sku)),
    fc.constantFrom(...WALLS),
  ),
  { maxLength: 25 },
);

describe('placementBox', () => {
  // The room is 144" x 120"; a B24 is 24" wide and deep, placed 6" from the wall's left end.
  it.each([
    ['north', { minX: 6, maxX: 30, minY: 0, maxY: 24 }],
    ['east', { minX: 120, maxX: 144, minY: 6, maxY: 30 }],
    ['south', { minX: 114, maxX: 138, minY: 96, maxY: 120 }],
    ['west', { minX: 0, maxX: 24, minY: 90, maxY: 114 }],
  ] as const)('measures from the left end of the %s wall', (wall, expected) => {
    const box = placementBox(empty.room, { wall, offset: inches(6) }, product('B24'));
    expect(box).toEqual({
      minX: inches(expected.minX),
      maxX: inches(expected.maxX),
      minY: inches(expected.minY),
      maxY: inches(expected.maxY),
      minZ: inches(0),
      maxZ: inches(34.5),
    });
  });
});

describe('findIssues', () => {
  it('accepts cabinets that touch, and wall cabinets above base cabinets', () => {
    const document = withPlacements(
      place('a', 'B24', 'north', 0),
      place('b', 'B24', 'north', 24),
      place('c', 'W3030', 'north', 0),
    );
    expect(findIssues(document, sampleCatalog)).toEqual([]);
  });

  it('reports overlaps along a wall and across a corner', () => {
    const document = withPlacements(
      place('a', 'B24', 'north', 120),
      place('b', 'B24', 'north', 110),
      place('c', 'B24', 'east', 0),
    );
    expect(findIssues(document, sampleCatalog)).toEqual([
      { code: 'overlap', placementId: 'a', otherId: 'b' },
      { code: 'overlap', placementId: 'a', otherId: 'c' },
      { code: 'overlap', placementId: 'b', otherId: 'c' },
    ]);
  });

  it('reports cabinets outside the room and unknown products', () => {
    const document = withPlacements(place('a', 'B24', 'north', 130), place('b', 'GONE', 'west', 0));
    expect(findIssues(document, sampleCatalog)).toEqual([
      { code: 'unknown-product', placementId: 'b' },
      { code: 'outside-room', placementId: 'a' },
    ]);
  });
});

describe('findFreeOffset', () => {
  it('fills the first gap that is wide enough', () => {
    const document = withPlacements(
      place('a', 'B24', 'north', 0),
      place('b', 'B24', 'north', 42),
      place('c', 'B24', 'north', 90),
    );
    const find = (sku: string) => findFreeOffset(document, sampleCatalog, product(sku), 'north');
    expect(find('DB18')).toBe(inches(24));
    expect(find('B24')).toBe(inches(66));
  });

  it('starts clear of a cabinet around the corner', () => {
    const document = withPlacements(place('a', 'B24', 'north', 120));
    expect(findFreeOffset(document, sampleCatalog, product('B24'), 'east')).toBe(inches(24));
  });

  it('returns undefined on a full wall', () => {
    const document = fill(Array.from({ length: 6 }, () => ['B24', 'north'] as const));
    expect(document.placements).toHaveLength(6);
    expect(findFreeOffset(document, sampleCatalog, product('B15'), 'north')).toBeUndefined();
  });

  it('never creates a layout issue', async () => {
    await fc.assert(
      fc.property(requests, (items) => {
        expect(findIssues(fill(items), sampleCatalog)).toEqual([]);
      }),
    );
  });

  it('never misses a spot further left', async () => {
    await fc.assert(
      fc.property(requests, fc.constantFrom(...WALLS), (items, wall) => {
        const document = fill(items);
        const candidate = product('B15');
        const found = findFreeOffset(document, sampleCatalog, candidate, wall);
        // Every sample width is a multiple of 3", so a 3" scan visits every possible position.
        const limit = found ?? wallLength(document.room, wall);
        for (let offset = ZERO_LENGTH; offset < limit; offset = addLengths(offset, inches(3))) {
          const placement = { id: 'probe', sku: candidate.sku, wall, offset };
          const probe = applyCommand(document, { type: 'add-placement', placement });
          expect(findIssues(probe, sampleCatalog)).not.toEqual([]);
        }
      }),
    );
  });
});

describe('applyCommand', () => {
  const one = withPlacements(place('a', 'B24', 'north', 0));

  it('moves and removes without changing the original', () => {
    const moved = applyCommand(one, {
      type: 'move-placement',
      id: 'a',
      wall: 'west',
      offset: inches(12),
    });
    expect(moved.placements).toEqual([place('a', 'B24', 'west', 12)]);
    expect(applyCommand(moved, { type: 'remove-placement', id: 'a' }).placements).toEqual([]);
    expect(one.placements).toEqual([place('a', 'B24', 'north', 0)]);
  });

  it('changes the room, door style and finish', () => {
    const room = { width: inches(100), depth: inches(90), height: inches(108) };
    expect(applyCommand(one, { type: 'set-room', room }).room).toEqual(room);
    expect(applyCommand(one, { type: 'set-door-style', doorStyleId: 'shaker' }).doorStyleId).toBe(
      'shaker',
    );
    expect(applyCommand(one, { type: 'set-finish', finishId: 'navy' }).finishId).toBe('navy');
  });

  it('rejects duplicate ids and missing placements', () => {
    const placement = place('a', 'B15', 'east', 0);
    expect(() => applyCommand(one, { type: 'add-placement', placement })).toThrow(/already exists/);
    expect(() => applyCommand(one, { type: 'remove-placement', id: 'x' })).toThrow(/not exist/);
  });
});

describe('history', () => {
  it('undoes, redoes and drops the redo branch after a new change', () => {
    const second = pushHistory(pushHistory(createHistory(1), 2), 3);
    const undone = undo(undo(second));
    expect(undone.present).toBe(1);
    expect(redo(undone).present).toBe(2);
    expect(redo(redo(redo(undone))).present).toBe(3);
    expect(pushHistory(undone, 9).future).toEqual([]);
  });

  it('ignores no-ops', () => {
    const history = createHistory(1);
    expect(undo(history)).toBe(history);
    expect(redo(history)).toBe(history);
    expect(pushHistory(history, 1)).toBe(history);
  });
});

describe('design file', () => {
  it('round-trips any layout', async () => {
    await fc.assert(
      fc.property(requests, (items) => {
        const document = fill(items);
        expect(deserializeDesign(serializeDesign(document))).toEqual(document);
      }),
    );
  });

  it('rejects damaged, foreign and newer files', () => {
    const text = serializeDesign(withPlacements(place('a', 'B24', 'north', 0)));
    expect(() => deserializeDesign(text.slice(0, 40))).toThrow(SyntaxError);
    expect(() => deserializeDesign('{}')).toThrow();
    expect(() =>
      deserializeDesign(text.replace('"formatVersion": 1', '"formatVersion": 2')),
    ).toThrow();
    expect(() => deserializeDesign(text.replace('"north"', '"ceiling"'))).toThrow();
  });

  it('rejects duplicate placement ids', () => {
    const duplicate = place('a', 'B24', 'north', 0);
    expect(() => deserializeDesign(serializeDesign(withPlacements(duplicate, duplicate)))).toThrow(
      /unique/,
    );
  });
});
