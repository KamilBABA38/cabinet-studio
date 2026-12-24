# Roadmap

The goal is to cover the whole job a kitchen and bath designer does: measure, design, present, quote
and order. The owner wants every capability that Cyncly Design Flex offers, in our own design.

The capability list was compiled on 2026-12-23 from public pages: the Design Flex feature and plan
pages, the 14.9 to 14.11 release notes, the help center's topic list and the "Getting Started" video
titles. It describes what a designer can do, in our own words. Do not copy their screens, icons,
texts, catalogs or file formats. The owner should correct it from daily use.

Checked items are in `apps/designer`. Steps are in the proposed working order.

## Done

- [x] Tools, repository, checks, tests and CI
- [x] Plan with snapping, dimensions, overlap warnings, undo; islands, appliances, sinks, openings
- [x] LineCraft catalog with partner prices per door style, price import, catalog editor
- [x] Corner cabinets, fillers, panels, automatic toe kick and crown, simple automatic countertops
- [x] Wall elevations, 3D view, photo render with daylight and evening light, decor
- [x] Own photo engine: believable daylight and materials, detailed appliances, seconds instead of minutes
- [x] Markup, tax, delivery, installation, printed quote / PDF, Excel list
- [x] Autosave in the browser, projects saved to files, all projects backed up in one file
- [x] Tools grouped in tabs: Home, Room layout, Items, Surfaces, Annotations, Presentation
- [x] Light and dark mode

## 1. Draw any room

- [x] Rooms of any shape: L, U, open plan, angled walls, inner walls with thickness
- [x] Half walls, wall openings without a door
- [x] Doors and windows of any size, placed exactly from either corner, sill height
- [x] Walls connect to each other; rooms with one, two or three walls, each with its own elevation
- [x] Walls drawn outside the room have their own floor
- [x] Ready wall shapes: straight, L, U and box, placed by click or drag, with exact sizes
- [x] Room doors hinged left or right, opening in, out or sliding
- [x] New project from a PDF, scan or photo of a plan with handwriting: read by a free AI model on this
      computer, checked by the user
- [ ] Try the plan reader with real plans; rooms that are not a rectangle
- [ ] Pass-throughs, niches, arches; door and window types
- [ ] Soffits, beams, columns, stairs, sloped ceilings
- [ ] Plumbing, electrical and gas marks, and reserved areas

## 2. Edit faster

- [x] Select several items, or a whole row or island; move them an exact distance, copy, delete
- [x] The whole room mirrored with one click
- [ ] Lasting groups, paste of several items, lock, centre between walls
- [ ] Drag cabinets in 3D and in elevations
- [ ] Place by exact distance; construction lines for islands
- [x] Two-tone kitchens: a door style per cabinet, island or row, in prices, drawings and 3D
- [ ] Change one cabinet's finish or options; replace all items of a kind
- [ ] Reusable layouts ("ideas") and command search

## 3. Countertops, trims and backsplash

- [x] Overhang and thickness, separate pieces of any size, material per cabinet or piece
- [x] Countertop, tile and floor from the user's own photo
- [x] The user's own picture outside the windows, in 3D, photos and the quote
- [x] Click a countertop and drag its sides, or type its size
- [x] Crown, light rail, toe kick, base and other moldings placed in the design, edited per run
- [x] Trays, trash bins and glass racks placed in cabinets
- [ ] Countertops with their own shape: corners, radius, notches, joints, waterfall ends
- [ ] Edge profiles, thickness, sink and cooktop cut-outs, supports; price per material
- [ ] Stacked moldings
- [x] Backsplash tile priced by the square foot, and a 4" backsplash that is part of the countertop
- [ ] Backsplash and floor tile layouts per wall or area

## 4. Drawings to hand over

- [x] Dimensions, notes and arrows placed by hand
- [x] Countertop sizes on the plan on every tab; two presses of the mouse wheel fit the view
- [ ] Symbols and a numbered legend
- [ ] Sheets with a title block, company logo and several views, printed to scale (PDF)
- [x] Clearance warnings: narrow walkways, drawers and doors that hit something, with own limits
- [ ] More planning checks, written in our own words
- [ ] Separate elevation window for a second monitor
- [ ] DXF export

## 5. Selling

- [x] Total price of the kitchen in every door style, with one click to switch
- [x] Order and installer list without prices, printed or for Excel
- [ ] Quote versions, and a warning when a quote is older than its design
- [x] A discount per project, own costs and credits, company logo and own text on the quote
- [ ] Discounts and surcharges by catalog
- [x] Countertop list for the shop: pieces, sizes, material, sinks and the plan, without prices
- [ ] Contract with payment schedule, order form for the supplier
- [ ] Catalog versions, with prices pinned per design

## 6. Presentation

- [ ] 360° panoramas, with a viewer for phone and VR headset
- [x] Photo renders and 3D views saved with the project, shown with their names in the printed quote
- [ ] Line and sketch views, open doors and drawers
- [ ] Placeable lights, own textures, a larger decor library, 3D model import
- [ ] Presentation document that combines renders, drawings and quote

## 7. Customers and projects

- [ ] Leads, customers, project status board, budgets and history
- [ ] Documents attached to a project; invoices and receipts

## 8. Online services (need a server, accounts and running costs)

- [ ] Cloud storage and backup, team accounts, showrooms and permissions
- [ ] Client link to view and comment on a design
- [ ] Card and bank payments through a payment provider
- [ ] AI image enhancement
- [ ] Room measurements from a phone scan
- [ ] Data exchange with accounting and ordering systems

## 9. Other products

- [x] Windows desktop build with installer, released on GitHub at every push to `main`
- [ ] Automatic updates and a signed installer
- [ ] Closets and storage with cut lists
- [ ] Vanity and bath specifics: showers, tubs, niches
- [ ] Other manufacturers' catalogs
- [ ] Licensing and billing; final name, brand and trademark check
- [ ] Nesting and CNC output (to decide)

## Risks to settle early

- **Catalog content.** Each manufacturer's catalog and prices need that manufacturer's agreement and
  constant upkeep.
- **Speed on office computers.** Photos adapt to the graphics card, but were measured only on a strong
  one. Measure on a typical office computer before adding heavier rendering.
