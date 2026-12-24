/* What LineCraft has in its warehouse: which items of a design are out of stock, and until when.
   Pure functions: no DOM, no network and no app state, so they can be tested on their own.

   The list is { 'W3030|SW': [how many are there, when more come (seconds, 0: unknown)] }. Items that
   are the same in every door style have nothing after the line. Prices are never in it. */
const STYLES = { White: 'SW', Dove: 'SD', Grain: 'SG', Evergreen: 'SE' };
/* LineCraft's names that are not our code with something behind it */
const NAMES = { 'Touch-Up': 'PUTTY PEN' };
const key = (code, style) => code.toUpperCase() + '|' + (style || '');

/* 'W3030 Shaker White', 'CM (COVE) Shaker Dove' or 'RRP9624 1-1/2 Shaker Grain' as our code and style */
export function nameToKey(name) {
  const m = /^(\S+)(?:\s.*?)??(?:\s+Shaker\s+(White|Dove|Grain|Evergreen))?$/.exec(name.trim());
  return m && key(NAMES[m[1]] ?? m[1], STYLES[m[2]]);
}
/* rows: [name, quantity, status, date in seconds] as they come from LineCraft's page */
export function readStock(rows) {
  const list = {};
  for (const r of Array.isArray(rows) ? rows : []) {
    const [name, qty, status, date] = Array.isArray(r) ? r : [],
      k = typeof name === 'string' && nameToKey(name);
    if (!k || !Number.isFinite(qty)) continue;
    const left = Math.max(0, Math.floor(qty));
    /* of an item that is there, the date is only the time of the question */
    list[k] = [left, status !== 'in_stock' && date > 0 ? Math.floor(date) : 0];
  }
  return list;
}
/* How many of each item a design needs. rows: { code, style, qty } of the price list */
export function needs(rows) {
  const out = new Map();
  for (const { code, style, qty } of rows) {
    const k = key(code, style);
    out.set(k, (out.get(k) || 0) + qty);
  }
  return out;
}
/* What is known about an item, or null */
export const stockOf = (list, code, style) =>
  list?.[key(code, style)] ?? list?.[key(code, '')] ?? null;
/* The items of which there are not enough: key -> { code, style, need, left, back } */
export function shortages(need, list) {
  const out = new Map();
  for (const [k, n] of need) {
    const [code, style] = k.split('|'),
      at = stockOf(list, code, style);
    if (at && at[0] < n) out.set(k, { code, style, need: n, left: at[0], back: at[1] });
  }
  return out;
}
export const shortOf = (short, code, style) =>
  short.get(key(code, style)) ?? short.get(key(code, '')) ?? null;
/* The date that more come, as a text; now: milliseconds */
export function backText(back, now) {
  if (!back) return '';
  const d = new Date(back * 1000),
    year = d.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' };
  return back * 1000 < now
    ? ''
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...year });
}
/* style: the name of the door style, '' when it does not matter */
export function sayShort({ code, left, need, back }, style, now) {
  const what = code + (style ? ` in ${style}` : ''),
    day = backText(back, now);
  return left
    ? `LineCraft has only ${left} of ${what}. This design uses ${need}.`
    : `${what} is out of stock at LineCraft. ${day ? `Expected back ${day}.` : 'No date yet.'}`;
}
