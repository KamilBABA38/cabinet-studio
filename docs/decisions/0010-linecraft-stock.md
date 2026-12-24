# 10. LineCraft's stock in the layout

Date: 2026-12-24. Status: built.

## Context

Cabinets are sometimes out of stock at LineCraft. Its partner site shows that with the date they come
back, but only to a partner who is signed in, and it changes all the time. The owner wants a warning
when such an item is placed. Placing it must still work.

## Decision

- **The Windows app shows the partner site in a window of its own.** The owner signs in there once, on
  LineCraft's own page. The window is hidden otherwise. The app never sees or keeps the password.
- **It only asks the site's own product search**, the question that the "New Quote" page also asks. That
  changes nothing at LineCraft. It asks for everything at the start and every 10 minutes (9 small
  requests), and for the items that were just added after a change.
- **Only name, quantity, status and date leave that window.** The answer also has partner prices; they
  stay behind (`stock.page.js`). `stock.rs` lets only the app's page ask and only that window answer.
- **A shortage is worked out, never saved in a project**: the quantity in stock against what the whole
  design uses, per door style. The last list is kept on this computer with its time.
- Warnings are for the owner: on the plan, the panels, the price list on the screen and the order list.
  They are not on quotes and not in customer links.

## Consequences

- When LineCraft changes its site, the app says that it could not be reached until `stock.page.js` is
  changed. Everything else keeps working. An official feed from LineCraft would replace that one file.
- The browser version cannot ask: a web page may not read another site.
