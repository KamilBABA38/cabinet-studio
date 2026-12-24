import type { Catalog, Product } from '@studio/catalog';
import { placedCabinets, type DesignDocument, type Room, type Wall } from '@studio/design';
import { inches, subtractLengths, toMetres, type Length } from '@studio/units';

export type Vector3 = readonly [x: number, y: number, z: number];
export type PartKind = 'carcass' | 'front' | 'toe-kick' | 'countertop';

export interface ScenePart {
  readonly kind: PartKind;
  readonly center: Vector3;
  readonly size: Vector3;
}

/**
 * A cabinet ready to draw, in metres with y up.
 *
 * Parts use the cabinet's own frame: x runs along the wall from the cabinet's left side, z points
 * into the room. `position` and `rotationY` place that frame in the room.
 */
export interface SceneCabinet {
  readonly id: string;
  readonly position: Vector3;
  readonly rotationY: number;
  readonly parts: readonly ScenePart[];
}

const metres = (valueInInches: number) => toMetres(inches(valueInInches));

const TOE_KICK_HEIGHT = metres(4.5);
const TOE_KICK_RECESS = metres(3);
const FRONT_THICKNESS = metres(0.75);
const FRONT_GAP = metres(0.125);
const TOP_DRAWER_HEIGHT = metres(6);
const COUNTERTOP_THICKNESS = metres(1.5);
const COUNTERTOP_OVERHANG = metres(1.5);

export function buildScene(document: DesignDocument, catalog: Catalog): SceneCabinet[] {
  return placedCabinets(document, catalog).map(({ placement, product }) => ({
    id: placement.id,
    ...wallFrame(document.room, placement.wall, placement.offset),
    parts: cabinetParts(product),
  }));
}

function wallFrame(
  room: Room,
  wall: Wall,
  offset: Length,
): Pick<SceneCabinet, 'position' | 'rotationY'> {
  const width = toMetres(room.width);
  const depth = toMetres(room.depth);
  switch (wall) {
    case 'north':
      return { position: [toMetres(offset), 0, 0], rotationY: 0 };
    case 'east':
      return { position: [width, 0, toMetres(offset)], rotationY: -Math.PI / 2 };
    case 'south':
      return {
        position: [toMetres(subtractLengths(room.width, offset)), 0, depth],
        rotationY: Math.PI,
      };
    case 'west':
      return {
        position: [0, 0, toMetres(subtractLengths(room.depth, offset))],
        rotationY: Math.PI / 2,
      };
  }
}

function cabinetParts(product: Product): ScenePart[] {
  const width = toMetres(product.width);
  const depth = toMetres(product.depth);
  const floor = toMetres(product.elevation);
  const top = floor + toMetres(product.height);
  const bottom = product.category === 'wall' ? floor : floor + TOE_KICK_HEIGHT;

  const parts = [box('carcass', [0, bottom, 0], [width, top, depth])];
  if (bottom > floor) {
    parts.push(box('toe-kick', [0, floor, 0], [width, bottom, depth - TOE_KICK_RECESS]));
  }
  if (product.category === 'base') {
    parts.push(
      box(
        'countertop',
        [0, top, 0],
        [width, top + COUNTERTOP_THICKNESS, depth + COUNTERTOP_OVERHANG],
      ),
    );
  }

  const front = (left: number, low: number, right: number, high: number) =>
    box(
      'front',
      [left + FRONT_GAP, low + FRONT_GAP, depth],
      [right - FRONT_GAP, high - FRONT_GAP, depth + FRONT_THICKNESS],
    );

  // Without doors the drawers share the whole front; otherwise they sit in a row above the doors.
  const drawerHeight =
    product.doors === 0 ? (top - bottom) / Math.max(product.drawers, 1) : TOP_DRAWER_HEIGHT;
  for (let index = 0; index < product.drawers; index++) {
    const high = top - index * drawerHeight;
    parts.push(front(0, high - drawerHeight, width, high));
  }
  const doorTop = top - product.drawers * drawerHeight;
  const doorWidth = width / Math.max(product.doors, 1);
  for (let index = 0; index < product.doors; index++) {
    parts.push(front(index * doorWidth, bottom, (index + 1) * doorWidth, doorTop));
  }
  return parts;
}

function box(kind: PartKind, min: Vector3, max: Vector3): ScenePart {
  return {
    kind,
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
  };
}
