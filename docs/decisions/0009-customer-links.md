# 9. A 3D link for the customer

Date: 2026-12-24. Status: built and tested on this computer, not on the internet yet.

## Context

The owner wants a button that makes a link for a customer, who then walks around in the kitchen and
opens the cabinets on a phone or computer, without changing anything. Until now nothing of a project
left the owner's computer.

## Decision

- **Short links in the owner's own Cloudflare account** (chosen by the owner over a long link that
  holds the whole kitchen, and over a file). A Worker (`src/links/worker.js`) serves the page and keeps
  one kitchen per link in KV. The free plan is far more than enough: the page itself is not counted,
  and there are 100,000 reads and 1,000 writes a day.
- **The page is a build of the designer's own 3D code** (`vite build --mode viewer`), so the customer
  sees what the owner sees. The build drops the statements that start the app; what is then unused falls
  away. It stops with an error when a private file, the catalog, prices or the quote would be in it.
- **`shareable()` in `src/links/share.js` names every field that leaves the computer.** Prices, names,
  addresses, notes and cabinet codes are not among them, and a test fails when one gets through.
- **Anybody with the link can open it.** The id has 128 random bits, search engines are told to stay
  away, and the owner can turn a link off. Making, changing and turning off need a key that only the app
  and the Worker know. The app gets it once, with the address, as a setup code.
- The link of a project is kept in the app, not in the project, so a copied project gets its own link.
- A link shows the design as it was when the owner last updated it, never a half-finished change.

## Consequences

- `links/publish.mjs` puts the page online. It runs only when the owner asks. When the drawing code or
  `FORMAT` changes, old links must still open: publish the page again and keep reading old formats.
- `links/serve.mjs` is the same service on this computer, for the browser tests.
- The Windows app may only reach `https://*.workers.dev/api/links`. Another address needs a change in
  `tauri.conf.json`.
