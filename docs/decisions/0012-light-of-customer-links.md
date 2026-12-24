# 12. The customer page calculates its own light

Date: 2026-12-24. Status: built and tested on one computer, not on the internet yet.

## Context

The page behind a 3D link (decision 9) looked poor next to a photo of the same kitchen. The largest
differences: no light from surface to surface, no light from windows, lamps and under the cabinets, no
reflections, plain appliances, nothing on the counters, other colours and exposure. Links that were sent
already must keep working, nothing may cost money, and phones without WebGPU must stay smooth.

## Decision

- **The device of the customer calculates the light once and keeps it in a light map** (`light.js`,
  WebGL 2, in short steps). After that every picture is cheap, and the customer can walk and open doors.
  Flat faces get one dot per inch, small and curved things single points (`charts.js`).
- **The page draws the kitchen with the details, objects, lamps, sun and film curve of the photos**
  (`lit.js`). It takes every shape and material from `view3d.js`, so new ones show up by themselves.
- **When the customer stands still inside the room, the photo engine of the app makes a photo** of the
  same view, in the same light and exposure, and it fades in (`still.js`). The first touch removes it.
  Only with WebGPU, and not when the browser is asked to save data.
- **Reflections are seen from one place only**, so while moving each surface gets them as bright as its own
  light, and steel nearly grey: otherwise a range behind an island shines like the sunny floor.
- **When the camera stands still, eight pictures are averaged**, each a part of a dot aside, so that thin
  lines are not dotted. A moving picture costs nothing more.
- **Small copies of textures, models, sky and noise filter are part of the page** (`src/viewer/media`,
  made by `links/media.mjs`; Poly Haven CC0, the filter's numbers Apache 2.0). What is missing there comes
  from Poly Haven in half the size. The page no longer needs another address for a usual kitchen.
- Rejected: light worked out by the owner and sent along. It would add megabytes to every link, not help
  old links, and not fit any more after a change of the drawing code.

## Measured (made-up kitchen of 41 items, GeForce RTX 2070 SUPER, empty cache)

|                                            | old page  | new page                    |
| ------------------------------------------ | --------- | --------------------------- |
| loaded                                     | 17.2 MB   | 3.3 MB, with a photo 5.2 MB |
| kitchen visible                            | 3.3-3.6 s | 4.1-6.6 s, already lit      |
| the same, processor 4 times slower, phone  | 12.1 s    | 10-12 s                     |
| one frame, 1600 x 900                      | 6-8 ms    | 3-4 ms                      |
| all light there / photo visible / finished | -         | 6.4-9 s / 2-4.5 s / 5-8 s   |

## Consequences

- Without a graphics card, without support for light maps, or after any error the page shows the plain 3D
  view, as before. Until the light is there it does so after 12 seconds.
- A phone gets fewer dots, fewer rays and a smaller photo (`effort.js`). Not measured on a real phone.
- The overview from outside has no photo: a photo without ceiling and front walls has other light.
- The soft light that photos place beside the camera is left out, because light in the map cannot move.
- A new texture or model works without a copy, but loads faster with one: add it to `links/media.mjs`.
