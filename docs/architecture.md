# Architecture

There are two apps. `apps/designer` is the product and stands on its own: `core.js` keeps the project,
draws the 2D views and calculates prices, and `view3d.js` draws 3D and photo renders from the same
project. `photo/` calculates the photo renders on WebGPU ([decision 8](decisions/0008-own-photo-engine.md)). `outside.js` places the user's picture behind the windows.
[Decision 3](decisions/0003-designer-as-main-app.md) explains why. `apps/desktop` shows the
same page in a Windows program ([decision 4](decisions/0004-tauri-desktop-app.md)). The rest of this page
describes the typed packages and `apps/studio`, the first slice built on them.

## Layers

```
units  <-  catalog  <-  design  <-  quote  <-  apps/studio
```

Each package may use only what is to its left. `packages/` holds the product's rules and knows nothing
about screens, so the same code can later run in a desktop build, on a server or in a batch job.
`.dependency-cruiser.cjs` enforces this.

## Data flow

1. The user acts, and the interface creates a `DesignCommand`.
2. `applyCommand` returns a new `DesignDocument`; the old one goes onto the undo history.
3. Everything on screen is computed from the document and the catalog: `placedCabinets` (geometry),
   `findIssues` (layout check), `createQuote` (prices), `buildScene` (3D).

The document stores only what the user decided. That keeps saved files small and means a rule or
drawing can improve without converting old designs.

## Coordinates

- **Room:** origin at the floor in the north-west corner. x runs east, y runs south, z runs up.
- **Along a wall:** a placement's `offset` starts at the wall's left end as seen by someone inside the
  room facing it. This is how installers measure.
- **3D view:** three.js uses metres with y up, so room (x, y, z) becomes scene (x, z, y).
  `build-scene.ts` is the only place that converts, and a test compares it with the layout on all four
  walls.

## Precision

`Length` is a whole number of nanometres and `Money` a whole number of cents. See
[decision 2](decisions/0002-exact-units.md).

## Tests

| Level       | Tool                 | Covers                                                     |
| ----------- | -------------------- | ---------------------------------------------------------- |
| Rules       | Vitest               | Known examples of units, layout, pricing and files         |
| Invariants  | fast-check           | Properties that must hold for any layout, found by fuzzing |
| Application | Playwright           | What a user does, in a real browser on a production build  |
| Structure   | dependency-cruiser   | Layers and imports                                         |
| Coverage    | Vitest (95% minimum) | `packages/` and scene building                             |

3D pictures are tested through the scene's data, not by comparing pixels, because graphics drivers
draw slightly different pixels.

## Known limits of the first slice

- Rooms are rectangular, and cabinets stand against a wall. No islands, doors or windows yet.
- The layout check covers cabinet boxes only, not doors opening, fillers, countertops or clearances.
- One built-in catalog. A design records the catalog's id but not its version or prices, so a price
  change also changes old quotes. Catalog versions must come before real catalogs.
