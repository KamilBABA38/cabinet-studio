/* The user's own lines on the quote, such as "Remove the old kitchen". Pure and unit-tested.
   A cost: { id, text, amt, tax }. A negative amount is a credit. The discount does not lower them. */
const MOST = 1e7;

/* "$1,250.50", "1250.5" or "-200" as dollars and cents; anything else is 0 */
export function amount(text) {
  const n = Number(String(text).replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && Math.abs(n) <= MOST ? Math.round(n * 100) / 100 + 0 : 0;
}

/* Costs from a file: leaves out what is not a cost, so that a damaged file still opens */
export function readCosts(list, newId) {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .filter((c) => c && typeof c === 'object')
    .map((c) => {
      const id = /^[\w-]{1,60}$/.test(c.id) && !seen.has(c.id) ? c.id : newId();
      seen.add(id);
      return { id, text: String(c.text ?? '').slice(0, 200), amt: amount(c.amt), tax: !!c.tax };
    });
}

/* What the quote shows: lines before the tax, lines after it, and their sums */
export function splitCosts(list) {
  const shown = (list || [])
      .filter((c) => c.amt)
      .map((c) => ({ ...c, text: c.text.trim() || 'Other' })),
    sum = (a) => Math.round(a.reduce((s, c) => s + c.amt, 0) * 100) / 100,
    taxed = shown.filter((c) => c.tax),
    free = shown.filter((c) => !c.tax);
  return { taxed, free, taxedSum: sum(taxed), freeSum: sum(free) };
}
