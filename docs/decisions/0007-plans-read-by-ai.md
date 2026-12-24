# 7. Plans are read by Claude with the user's own key, and always checked by the user

Date: 2026-12-23. Status: built, waiting for the owner's yes to the AI service and its costs.

The owner wants to upload a PDF, scan or photo of a plan with handwriting and get a new layout.

- **The AI only describes, the app builds.** `planai.js` sends the pages to Claude
  (`claude-opus-5-6`) and gets a description in a fixed shape: walls in order, openings, cabinets,
  sizes, and how sure each one is. `planread.js` checks that answer like any foreign file.
  `planbuild.js` makes the room and places the cabinets with the rules of the app. It is pure and
  unit-tested, so another AI service would only replace `planai.js`.
- **No guess is hidden.** A size that is missing, unclear or contradicting becomes a remark that the
  user answers or confirms before the project is made. Remarks that were not confirmed are written
  under the new plan. A code that is not in the catalog is replaced by the nearest size with a remark.
- **The user's own key, on the user's own computer.** The app has no server, so the key is typed in
  by the user and the page calls the service directly. It is saved unencrypted in the storage of the
  browser or the Windows app (`kd.aikey`), never in a project, a saved file, the code or a log.
  Anthropic advises against keys in web pages because visitors could read them. Here the only visitor
  is the owner of the key. This has to change before the app is offered to others as a website: then a
  server must hold the key. A key with a monthly limit is recommended.
- **Nothing is sent without a click.** Before each sending the app says what goes out, how long it is
  kept (up to 30 days, which this model requires) and about what it costs. File names and prices are
  not sent.
- **Text on a plan is never an instruction.** The AI has no tools, and its answer can only fill the
  fixed shape, which the user then checks.
- **PDF pages are turned into pictures here** with pdf.js, because the service looks at pictures in a
  higher resolution than at PDF pages, and handwriting needs it. Large sheets are also sent in four
  enlarged parts. The decoders for scans run without WebAssembly to keep the security policy of the
  Windows app strict. That policy now allows `https://api.anthropic.com/v1/messages`.
- When Claude declines a page by mistake, the service passes it to another Claude model (`fallbacks`).

Prices were checked on 2026-12-23: $4 for a million tokens in, $20 out. The cost shown before sending
is an estimate and was not measured with real plans yet; the cost shown afterwards is counted.
