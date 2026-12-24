import type { Length } from '@studio/units';
import type { DesignDocument, Placement, Room, Wall } from './document';

/** Every change to a design. Commands are plain data so they can be logged, tested and undone. */
export type DesignCommand =
  | { readonly type: 'add-placement'; readonly placement: Placement }
  | {
      readonly type: 'move-placement';
      readonly id: string;
      readonly wall: Wall;
      readonly offset: Length;
    }
  | { readonly type: 'remove-placement'; readonly id: string }
  | { readonly type: 'set-room'; readonly room: Room }
  | { readonly type: 'set-door-style'; readonly doorStyleId: string }
  | { readonly type: 'set-finish'; readonly finishId: string };

/**
 * Applies a command and returns the new document; the input is never modified.
 *
 * Commands that refer to a missing placement, or reuse an id, are programming errors and throw.
 * Bad layouts (overlaps, cabinets outside the room) are allowed and reported by `findIssues`.
 */
export function applyCommand(document: DesignDocument, command: DesignCommand): DesignDocument {
  switch (command.type) {
    case 'add-placement': {
      const { placement } = command;
      if (document.placements.some(({ id }) => id === placement.id)) {
        throw new Error(`Placement ${placement.id} already exists`);
      }
      return { ...document, placements: [...document.placements, placement] };
    }
    case 'move-placement': {
      const { id, wall, offset } = command;
      requirePlacement(document, id);
      return {
        ...document,
        placements: document.placements.map((placement) =>
          placement.id === id ? { ...placement, wall, offset } : placement,
        ),
      };
    }
    case 'remove-placement':
      requirePlacement(document, command.id);
      return {
        ...document,
        placements: document.placements.filter(({ id }) => id !== command.id),
      };
    case 'set-room':
      return { ...document, room: command.room };
    case 'set-door-style':
      return { ...document, doorStyleId: command.doorStyleId };
    case 'set-finish':
      return { ...document, finishId: command.finishId };
  }
}

function requirePlacement(document: DesignDocument, id: string): void {
  if (!document.placements.some((placement) => placement.id === id)) {
    throw new Error(`Placement ${id} does not exist`);
  }
}
