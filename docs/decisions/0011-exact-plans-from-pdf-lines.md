# 11. Plans from a design program are copied from their lines

Date: 2026-12-24. Status: accepted.

The owner's plans come as PDF files that a design program printed. The AI of
[decision 7](0007-plans-read-by-ai.md) needed about four minutes for each page of them, and it takes every
kitchen as one rectangular room.

- **No AI when the page has lines.** In such a PDF every wall and cabinet is an outline to scale and
  every code is a text. `planlines.js` copies them in a moment, with exact places, any number of wall
  groups, and islands. It is pure and unit-tested. The AI stays for scans, photos and sketches.
- **Found by size, not by color or layer.** A cabinet is the outline next to a code that is as wide and
  as deep as the catalog says. The same comparison gives the scale. Colors and layers are different for
  every user of a design program.
- **Drawn walls.** The result has walls that the user could have drawn (`P.walls`, `P.room.free`), not
  the built-in room.
- **Nothing is hidden.** What the page does not say (heights, the door color, the model of an appliance,
  window or door) and every code without an outline is a remark in the list, as in decision 7. A
  filler whose code is not in the catalog becomes the filler of the same width, with a remark.
- **Only printouts are read.** We read the PDF that the user has, never the file format of another
  program.
- **One page is read.** It is the one with the most cabinet codes until the user chooses another.

For scans, the reader now asks for a shorter answer and sends a smaller picture (1280 points). On the
owner's computer an invented photo took 58 seconds instead of 101 with the larger picture, and all 14 texts
were the same. Forcing the whole model onto the graphics card took between 48 seconds and three minutes,
depending on what else was open, so Ollama decides that by itself. Not tried yet: large sheets with
small writing.

Limits: walls and cabinets must be level or upright on the page. Elevations are not read, so heights
are not known. It was tried with one real plan and invented ones.
