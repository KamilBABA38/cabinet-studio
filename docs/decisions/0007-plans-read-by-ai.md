# 7. Plans are read by a free AI model on the user's computer, and always checked by the user

Date: 2026-12-24. Status: built.

The owner wants to upload a PDF, scan or photo of a plan with handwriting and get a new layout, and
does not want to pay for each plan.

- **Free and local.** Ollama runs the open model `qwen3-vl:8b-instruct` on the user's own computer.
  No page leaves it, there is no key and no cost. The owner installed both on 2026-12-23. The app
  does not install them; when they are missing it says what to do.
- **The model copies, the app thinks.** Asked to describe the whole room, the model mixed up walls and
  sizes (12'-6" instead of 13'-6", a wall cabinet left out) or needed more than five minutes. Asked
  only what is written and where, and which rectangles there are, it copied all 14 texts of an
  invented plan correctly in four handwritings, in about a minute each. So `planlocal.js` asks only
  that, and `planmarks.js` works out walls, openings and cabinets with plain, tested rules.
- **No guess is hidden.** A size that is missing, unclear or does not fit the drawing becomes a
  remark that the user answers or confirms before the project is made. Remarks that were not
  confirmed are written under the new plan. A code that is not in the catalog is replaced by the
  nearest size with a remark. Every reading also asks the user to compare all sizes with the plan.
- **The reader can be replaced.** `planread.js` says what a reader is, and `core.js` chooses it in one
  line. A paid online reader was built first and is not in the app: it is on the branch
  `claude/plan-import`, and needs the owner's yes.
- **Text on a plan is never an instruction.** The answer can only fill a fixed shape, which is
  checked like any foreign file.
- **PDF pages are turned into pictures here** with pdf.js. Its decoders for scans run without
  WebAssembly, to keep the security policy of the Windows app strict.
- **The Windows app passes the request on.** Ollama does not answer the page of the Windows app.
  Instead of changing Ollama's settings, `reader.rs` answers one address, `reader.localhost/chat`,
  and passes it on to Ollama on the same computer. It takes this one request from this one page only.

Since 2026-12-24 a PDF from a design program does not need the AI
([decision 11](0011-exact-plans-from-pdf-lines.md)).

Limits: every room is taken as a rectangle with four walls, seen from above, and only one page
becomes the plan; other pages are copied as notes. It needs a graphics card with about 8 GB. It was
only tried with invented plans in handwriting fonts, not with real handwriting or photos yet.
