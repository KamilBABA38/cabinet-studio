import type { Product } from '@studio/catalog';
import { addLengths, subtractLengths, ZERO_LENGTH, type Length } from '@studio/units';
import type { Placement, Room, Wall } from './document';

/**
 * An axis-aligned box in room coordinates.
 *
 * The origin is the floor at the north-west corner. x runs east, y runs south, z runs up.
 */
export interface Box {
  readonly minX: Length;
  readonly minY: Length;
  readonly minZ: Length;
  readonly maxX: Length;
  readonly maxY: Length;
  readonly maxZ: Length;
}

export function wallLength(room: Room, wall: Wall): Length {
  return wall === 'north' || wall === 'south' ? room.width : room.depth;
}

export function placementBox(
  room: Room,
  placement: Pick<Placement, 'wall' | 'offset'>,
  product: Product,
): Box {
  const start = placement.offset;
  const end = addLengths(start, product.width);
  const minZ = product.elevation;
  const maxZ = addLengths(minZ, product.height);
  const { width, depth } = room;

  switch (placement.wall) {
    case 'north':
      return { minX: start, maxX: end, minY: ZERO_LENGTH, maxY: product.depth, minZ, maxZ };
    case 'east':
      return {
        minX: subtractLengths(width, product.depth),
        maxX: width,
        minY: start,
        maxY: end,
        minZ,
        maxZ,
      };
    case 'south':
      return {
        minX: subtractLengths(width, end),
        maxX: subtractLengths(width, start),
        minY: subtractLengths(depth, product.depth),
        maxY: depth,
        minZ,
        maxZ,
      };
    case 'west':
      return {
        minX: ZERO_LENGTH,
        maxX: product.depth,
        minY: subtractLengths(depth, end),
        maxY: subtractLengths(depth, start),
        minZ,
        maxZ,
      };
  }
}

/** True when the boxes share volume. Boxes that only touch do not overlap. */
export function boxesOverlap(a: Box, b: Box): boolean {
  return (
    a.minX < b.maxX &&
    b.minX < a.maxX &&
    a.minY < b.maxY &&
    b.minY < a.maxY &&
    a.minZ < b.maxZ &&
    b.minZ < a.maxZ
  );
}

export function boxFitsRoom(room: Room, box: Box): boolean {
  return (
    box.minX >= 0 &&
    box.minY >= 0 &&
    box.minZ >= 0 &&
    box.maxX <= room.width &&
    box.maxY <= room.depth &&
    box.maxZ <= room.height
  );
}

/** Where the far side of a box lies when measured as an offset along the given wall. */
export function endOffsetAlongWall(room: Room, wall: Wall, box: Box): Length {
  switch (wall) {
    case 'north':
      return box.maxX;
    case 'east':
      return box.maxY;
    case 'south':
      return subtractLengths(room.width, box.minX);
    case 'west':
      return subtractLengths(room.depth, box.minY);
  }
}
