# 6. Moldings are items, accessories belong to a cabinet

Date: 2026-12-23. Status: accepted.

Moldings and accessories could only be added to the price list. The owner wants them in the design.

- A placed molding is an item of type `molding` in `P.items`, so selecting, moving, undo and saving
  work as for a cabinet. It is not a cabinet: overlap checks, snapping and dimensions skip it.
- A molding that was fitted to a row of cabinets remembers them in `on` and is fitted again after
  every change. It goes away with its cabinets. Editing it by hand removes `on`; from then on it
  stays as the user set it.
- An accessory (tray, trash bin, glass rack) is stored in the cabinet that holds it, in
  `acc: [{ code, q }]`, so it moves, copies and is deleted with that cabinet.
- The automatic toe kick and crown of the price list and 3D view skip cabinets that have a placed
  one, and both are added up before counting 8 ft pieces. Nothing is charged twice.
- Extras that are only in the price list (`P.extras`) still work as before.

Both are optional additions to format `v: 5`; older projects look and cost the same.
