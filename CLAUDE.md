# Cabinet Studio

Kitchen, bath and cabinet design software for the North American market. "Cabinet Studio" is a
working name. The owner knows the cabinet trade and writes in Turkish: answer in Turkish, and write
code, comments, commits and docs in English (`docs/tr/` is the exception).

Read before changing the design: [docs/architecture.md](docs/architecture.md),
[docs/roadmap.md](docs/roadmap.md), [docs/decisions/](docs/decisions/).

## Which app

`apps/designer` is the product, shown as "Cabinet Studio". It began as the owner's Cabinet Designer, moved in unchanged. The owner loves how it
looks and works, so never change or remove existing behaviour unless asked. It is plain JavaScript in
inches; the `Length`, `Money` and `DesignCommand` rules below apply to `packages/` and `apps/studio`
(the earlier first slice), not to it. See [decision 3](docs/decisions/0003-designer-as-main-app.md).

- `src/core.js`: data, geometry, prices, 2D drawing, interface. `src/view3d.js`: 3D and photo render.
  `src/linecraft.js`: LineCraft catalog.
- `src/photo/`: the photo engine on WebGPU and what is only in photos: detailed appliances, small
  objects ([decision 8](docs/decisions/0008-own-photo-engine.md)). `three-gpu-pathtracer` is only the
  fallback. `bench/render.mjs` measures photos and saves pictures of made-up kitchens.
- The designer's interface is English. The owner sells in the USA and only uses LineCraft Cabinetry.
- `apps/designer/private/` holds confidential partner prices and customer projects. The owner wants the
  prices (`linecraft-prices.txt`) in Git and in the Windows app, so the GitHub repository must stay
  private: never make it public, and never print the prices or put them anywhere else. Never commit or
  upload the projects (`projects.json`) or a `pnpm build` result, which contains them.
- `src/moldings.js`: which fronts a molding runs along, its profile and mitres, and which cabinets
  hold an accessory; pure and unit-tested. A molding with `on` follows its cabinets. `cut` is
  what the user changed on it by dragging its ends. An upright one (scribe, outside corner, batten)
  also has `side`, its place on that front (`uprightPlaces`). The shapes (`FACE`, `section`) are
  measured from LineCraft's specification guide; a crown leans, so it is lower than its board is wide. A light rail
  lies flat under the frame. `renew()` gives moldings of older designs these sizes.
- `src/automolds.js`: the toe kicks and crowns that go on by themselves (`P.opts.toe`, `P.opts.crown`);
  pure and unit-tested. `autoMolds()` in `core.js` draws them; they are never in `P.items` and have ids like
  `auto:toe:...`, so ask `itemOf(id)` or `sel()`, and never look for a selected item in `P.items`. The first
  change makes one a normal molding (`keepAutos()` in `commit()`). `bare` on a cabinet lists its fronts that
  get none any more; turning the switch on clears it. `part` on a molding: it keeps to a part of its row.
  What is drawn is what `calc()` counts (`autoLeft`): change both together. Quotes do not draw them.
- `src/moldparts.js`: one part of a molding taken off, a point that divides it, and a line that goes on from
  there; pure and unit-tested. A piece has `from`/`to` (its points, on a cabinet) or `side` (`as`/`bs`: only what
  goes around an end), and `on` lists only the fronts it touches: ask `isPiece()`. `line` is on what the user drew:
  it goes along with the molding it touches, and `meet()` miters their corner. Neither is ever filled in again by
  itself; only turning the automatic button off and on does that (`whole()`).
- `src/edges.js`: the shapes of a countertop's edge; pure and unit-tested. `P.opts.edge` is the edge of
  the kitchen, `edge` on an item its own. `open` on a cabinet is the angle of its doors and `pull` how
  far its trays are out: only 3D and photos show them.
- `src/dovetail.js`: the dovetailed corners of a drawer box and how far each drawer comes out; pure and
  unit-tested. `slid` on a cabinet lists the numbers of its fronts that stand out (3D and photos only).
- `src/connect.js`: countertops that the user connected into one piece (`join` on their items is the name of the
  group); pure and unit-tested. The stone in the gap and the outline are derived (`joined()` in `core.js`), never
  saved. A fill is a piece with `poly` and `of`; what sums or draws countertops must ask `joined()` too.
- `src/waterfall.js`: waterfall sides (an item of type `fall`), where one meets a countertop with a mitered
  corner (`joint`, never saved) and the shape of the edge goes on down to the floor (`legPieces`), and the bar top of a low wall (`cap` on a wall, `barTops()` in `core.js`:
  a derived countertop piece that is never an item); pure and unit-tested.
- `src/returnpanel.js`: the two boards of the dishwasher return panel (DWR3, not a filler) and on which side
  its panel is. `ret` is the side that the user chose; without it, away from the dishwasher. Pure and
  unit-tested.
- `src/resize.js`: dragging the sides of what is cut to size (`CUT`: fillers, panels, posts); pure and
  unit-tested. `src/panes.js`: dragging the panels beside the drawing wider.
- `src/knobs.js`: where the handle of a door is; pure and unit-tested. `knob` on a cabinet is what the user
  chose; without it, up on doors that end below 48".
- `src/handles.js`: the shapes and finishes of the handles and where they are on a front; pure and
  unit-tested (`handles3d.js`: the solid shapes). `P.style.handle` is the finish, `hshape` the shape;
  without it they are the slim bars of older designs, which must stay exactly as they are.
- `src/stones.js`: countertop stones and wood, drawn by our own code (`stoneworker.js` makes the large pictures);
  `grain`: its strips run along the countertop. `src/surfaces.js`: the herringbone floor; `src/paints.js`:
  wall paints. `P.style.paint` is one of their ids or a colour of the user (`#aabbcc`): ask `paintOf()`.
  Both pure and unit-tested. The fourth entry of a choice in `STYLE` is its group on the buttons.
- `src/woodhoods.js`: ten styles of wood range hoods as parts (boxes, rings, outlines) and their stains;
  pure and unit-tested. Elevations, the list, 3D and photos (`src/hoodmesh.js`) draw the same parts. An item of
  type `hood` with `hood` is one; without it, it is the steel hood. `color` (a cabinet color, a stain or any `#aabbcc`) and
  `band` are its finishes, `hoodFinish(item)` in `core.js`. LineCraft has no wood hoods: never make up a price.
- `src/tiles.js`: patterns, colours and grout of the tiles on the backsplash and the floor; pure and
  unit-tested. `P.style.tile` and `grout` (floor: `ftile`, `fgrout`) are colours that the user chose. A new
  pattern only needs one entry there.
- A cabinet for an inside corner has one door of two leaves: hinges at the outer end of one leaf, the handle
  at the outer end of the other (`hinge`). `P.opts.ceil` is false when the user took the ceiling away.
- `src/gaps.js`: the gaps from an item to the walls and to what stands next to it, seen from its front;
  pure and unit-tested.
- `src/doorstyles.js`: prices per door style and which cabinets stand in one piece; pure and
  unit-tested. An item with its own style has `color`; without it, it follows `P.style.color`. On
  the screen it is called "cabinet color", never "door style". Ask `doorOf(item)` in `core.js`, never `P.style.color`, for the style of a cabinet or molding.
- `src/backup.js`: all projects in one file; bringing one back never replaces a project. Pure and
  unit-tested.
- `src/mirror.js`: the whole design as in a mirror; `src/costs.js`: the user's own lines on the quote.
  Both pure and unit-tested.
- `src/geometry.js`: walls at any angle and snapping; `src/shapes.js`: the L, U and box of the Walls
  group; both pure and unit-tested. `P.room.free`: the outside walls were deleted, so the room is the
  floor between the drawn walls (`roomOfWalls`), renewed by every `commit()`.
- `src/wallmove.js`: which walls move together, where they snap, and pulling a square corner; pure and
  unit-tested. A drag never changes a wall's size, corners and typed numbers do. Cabinets are not
  attached to walls and stay where they are; only windows and doors go along. `src/materials.js`: the
  user's countertops, tiles and floors made from photos (IndexedDB, shared by all projects).
- `src/plan*.js`: a new project from a PDF or photo ([decision 7](docs/decisions/0007-plans-read-by-ai.md)).
  `planread.js` (shape and check of the reading), `planmarks.js` (from texts and rectangles to a
  room) and `planbuild.js` (makes the kitchen) are pure and unit-tested; `planlocal.js` is the only
  file that talks to the AI, which runs free on the user's own computer (Ollama). `planlines.js` (pure,
  unit-tested) copies a PDF of a design program from its lines instead, without the AI
  ([decision 11](docs/decisions/0011-exact-plans-from-pdf-lines.md)). Never hide a guess, and never add a
  paid or online reader without the owner's yes.
- `src/slides/`: the PowerPoint file of the Price list page, made without any library or online service.
  `deck.js` (what is on each slide), `pptx.js` (the file) and `zip.js` are pure and unit-tested; `window.js` is
  loaded on the first click. Money only comes in through `totRows()` in `core.js`, the lines of the quote, and
  only when it is ticked. After a change to `pptx.js`, open a file in the real PowerPoint: it is strict.
- `src/stock.js` (pure, unit-tested) and `src/stockroom.js`: which items LineCraft has not enough of
  ([decision 10](docs/decisions/0010-linecraft-stock.md)). Only the Windows app can ask: `stock.rs` reads the
  partner site in a hidden window where the owner signed in. Read only: never order, quote or change
  anything there, and never let its prices or the password through. Not on quotes or customer links.
- `src/links/` and `src/viewer/`: the 3D link for a customer
  ([decision 9](docs/decisions/0009-customer-links.md)). `share.js` names every field that leaves this
  computer: never add prices, names, notes or codes. `node links/publish.mjs` puts the page on the
  internet: only when the owner asks.
- The customer page has its own picture ([decision 12](docs/decisions/0012-light-of-customer-links.md)):
  `src/viewer/light.js` calculates the light on the customer's device into a light map, `lit.js` draws with
  it and `still.js` makes a photo when they stand still; `charts.js` and `effort.js` are pure and unit-tested.
  All shapes and materials come from `view3d.js` (`CUSTOMER`, `own`): never copy them. `links/media.mjs` makes
  the small textures and models of the page; `bench/link.mjs` measures it.
- The owner never uses the built-in room, only walls they draw. Build and test every feature with drawn
  walls (`f.wall`, `P.room.free`); `roomSide` in `geometry.js` tells which of them are outside walls.
- The plan on the screen has one colour for each kind of thing (`--kb`, `--ku`, ...; `planKey`); quotes keep
  their own. The length of a drawn wall is behind the wall, never on a side without a wall.
- Colours in `styles.css` and in drawings are CSS variables with a light and a dark value; print is
  always light.
- Saved projects use `v: 5`. A format change needs a step in `migrate()` and a test with an old project.
- The Windows app ([decision 4](docs/decisions/0004-tauri-desktop-app.md)) uses `private-data.desktop.js`
  and `seed.desktop.js` instead of the files without `.desktop`. A new outside address or a new kind of
  resource in the page must be added to the policy in `apps/desktop/src-tauri/tauri.conf.json`.
- Every push to `main` that passes the checks publishes a release on GitHub with the next version
  number (`.github/workflows/ci.yml`). Push only when the owner asks.

## Commands

- `pnpm dev`: run the designer at http://localhost:5173 (`pnpm dev:studio`: the first slice, port 5174)
- `pnpm package`: build and check the Windows installer, in `apps/desktop/dist` (needs Rust, see README)
- `pnpm check`: types, lint, format, package boundaries and unit tests, in parallel
- `pnpm e2e`: browser tests against a production build (uses the installed Edge)
- `pnpm fix`: apply lint fixes and formatting
- `pnpm test packages/design`: tests of one package

A change is done when `pnpm check` and `pnpm e2e` both pass.

## Rules

- **Lengths are `Length`** (whole nanometres) and **prices are `Money`** (whole cents), from
  `@studio/units`. Convert to plain numbers only to display or draw. Never do arithmetic on inches
  or dollars as floats.
- **Packages are pure**: no React, three.js, DOM, clock or randomness in `packages/`. Pass such
  values in. `pnpm check:boundaries` enforces the layers.
- **Every change to a design is a `DesignCommand`** applied by `applyCommand`, so undo always works.
- **Store decisions, derive the rest.** Geometry, issues and prices are computed from the document
  and never saved in it.
- **Validate at the edges.** Files and catalogs go through a zod schema; code inside trusts types.
- **Changing the saved file's shape** needs a new `formatVersion`, a migration, and a test that opens
  a file in the old format. Users' old designs must always open.
- **UI text lives in `messages.ts`**, in English and Turkish.
- Fix a bug by first writing a test that fails because of it. Use fast-check for geometry and pricing
  rules, and always `await fc.assert(...)`: it returns a promise, and a forgotten `await` hides
  failures.
- Never weaken a check, threshold or lint rule to make a change pass.

## Originality

The product must be original. Do not copy another vendor's code, icons, screens, texts, file formats
or catalog data (including Cyncly / 2020 products). Real manufacturers' catalogs and prices need that
manufacturer's permission; the sample catalog is invented. Do not paste NKBA guideline text; write
checks in our own words.

## Working in small steps

Take one roadmap item at a time and split it until a step fits in one reviewable commit. Record a
choice that is expensive to reverse as a short file in `docs/decisions/`.
