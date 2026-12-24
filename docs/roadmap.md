# Roadmap

The goal is to cover the whole job a kitchen and bath designer does: measure, design, present, quote
and order. Phases are in order of dependency. Each ends with something a designer can use.

The capability list comes from public descriptions of products in this category and general trade
practice. The owner should correct it from daily use.

## 0. Foundation (done)

- [x] Tools, repository, checks, tests and CI definition
- [x] Exact units, catalog format, design document, undo, file format
- [x] First slice: place cabinets, 3D and plan views, layout check, quote, save and open

Checked items below are in `apps/designer`.

## 1. Real rooms

- [ ] Rooms of any shape, including angled walls
- [x] Doors, windows and openings
- [x] Drag cabinets in plan, with snapping
- [ ] Drag cabinets in 3D
- [x] Islands and free-standing cabinets
- [x] Appliances and sinks
- [x] Autosave in the browser, projects saved to files

## 2. Real cabinetry

- [ ] Catalog versions, with prices pinned per design (before any real catalog)
- [x] LineCraft catalog with partner prices per door style
- [x] Corner cabinets, fillers, end panels, toe kicks, crown moulding
- [ ] Modifications and options: width changes, hinge side, finished ends, accessories
- [ ] Face-frame and frameless construction rules
- [ ] Countertops with edges, cut-outs and backsplash
- [ ] Clearance and planning checks
- [x] Price import from spreadsheets, and a catalog editor

## 3. Drawings

- [x] Dimensioned floor plan and wall elevations
- [ ] Title blocks, notes and print to scale (PDF)
- [ ] DXF export

## 4. Presentation

- [x] Materials, textures and lighting
- [x] Photorealistic images
- [ ] 360° views
- [ ] Shareable client link

## 5. Selling

- [x] Markup, sales tax, delivery and installation
- [x] Printed quote / PDF and Excel list
- [ ] Versions of a quote
- [ ] Order export to manufacturers
- [ ] Customers and projects

## 6. Product

- [ ] Accounts, cloud storage and teamwork
- [x] Windows desktop build with installer
- [ ] Automatic updates and a signed installer
- [ ] Licensing and billing
- [ ] Final name, brand and trademark check

## 7. Manufacturing (to decide)

- [ ] Cut lists, nesting and CNC output

## Risks to settle early

- **Catalog content.** Manufacturers' catalogs are what makes this kind of software useful, and they
  need agreements and constant upkeep. Talk to one or two manufacturers before phase 2 ends.
- **Rendering cost.** Photorealistic images need either a strong local GPU or paid servers. Try both
  in a small experiment before phase 4.
