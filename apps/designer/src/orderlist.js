/* The order and installer list: what to order and where it goes, without any price.
   Pure functions: no DOM and no app state, so they can be tested on their own.

   The list goes to installers, so it must never show what something costs. Rows are therefore built
   from the fields named here and nothing else; never spread an input row into them. */

/* cabinets: { n, code, name, style, size: [w, h, d] or null, hinge, note, acc: [{ code, q }] }, n = number
     on the plan, style = name of the door style. Cabinets that are the same in every way share a row.
   parts: { code, name, style, qty, nums, stock }, stock = sold in 8 ft pieces, style = '' when it does
     not matter. One row per code and style. */
export function orderList(cabinets, parts) {
  const rows = new Map(),
    extra = new Map();
  for (const { n, code, name, style, size, hinge, note, acc } of cabinets) {
    const a = acc
        .map(({ code, q }) => ({ code, q }))
        .sort((x, y) => (x.code < y.code ? -1 : x.code > y.code ? 1 : 0)),
      key = JSON.stringify([code, style, size, hinge, note, a]),
      r = rows.get(key);
    if (r) {
      r.qty++;
      r.nums.push(n);
    } else rows.set(key, { nums: [n], code, name, style, size, qty: 1, hinge, acc: a, note });
  }
  for (const { code, name, style, qty, nums, stock } of parts) {
    const key = JSON.stringify([code, style]),
      r = extra.get(key);
    if (r) {
      r.qty += qty;
      r.nums.push(...nums);
      r.stock ||= stock;
    } else extra.set(key, { nums: [...nums], code, name, style, qty, stock });
  }
  return { cabinets: [...rows.values()], parts: [...extra.values()] };
}
export const accessoryText = (acc) => acc.map((a) => `${a.q} × ${a.code}`).join(', ');
