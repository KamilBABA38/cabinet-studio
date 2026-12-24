# 5. Walls of any shape, and materials from photos

Date: 2026-12-23. Status: accepted.

## Walls

The designer only knew rectangular rooms, and an item's direction (0, 90, 180 or 270 degrees) told
which wall it stood on. Now `src/geometry.js` turns every room into a list of _faces_: sides of walls
at any angle, each with a left end, a direction and a way into the room.

- A plain rectangle is still saved as `{ w, d }`. Only other rooms have `room.pts`, a clockwise list of
  corners whose bounding box starts at 0, 0. `open: true` on a corner means no wall follows it.
- Inner walls are centre lines with a thickness and an optional height in `walls`.
- Which wall an item belongs to is worked out from its position, never saved. When a wall moves, what
  stands on it moves along.
- Plain rectangles without inner walls keep the older snapping and overlap code, so existing kitchens
  behave exactly as before.

Hand-placed notes are in `notes`, countertop sizes in `opts.ctO`, `opts.ctT` and `item.ct`. This made
the saved format `v: 5`; `migrate()` upgrades older projects.

## Photos

Photos are too large for localStorage and would be copied into every undo step. They live in
IndexedDB, shared by all projects, and a project only names them (`u:<id>`). A project saved to a file
carries the photos it uses. A missing photo falls back to the first standard material.

A photo of a surface is mirrored in both directions so that its edges always meet. The mirrored
picture is made once, because the renderer ignores mirrored wrapping.
