/* Runs in the window that shows LineCraft's partner site (stock.rs). It asks that site the same
   question as its own product search, which changes nothing there, and hands on four things of every
   item: name, quantity, status and date. Prices stay behind. */
globalThis.readLineCraftStock = async (id, codes) => {
  const LIMIT = 100,
    MOST_PAGES = 40;
  const search = async (text, page) => {
    const answer = await fetch('/dealer/api/products/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'call',
        id: 1,
        params: {
          search: text,
          search_type: 'all',
          collection: '',
          color: '',
          favorites_only: false,
          page,
          limit: LIMIT,
          quotation_id: null,
          quotation_lines: [],
        },
      }),
    });
    /* somebody who is not signed in is sent to the sign-in page, or gets an error */
    if (answer.status === 401 || answer.status === 403 || answer.redirected) throw 'signin';
    if (!answer.ok) throw 'offline';
    const { result, error } = await answer.json();
    if (/session|access/i.test(`${error?.data?.name} ${error?.message}`)) throw 'signin';
    if (!result?.success || !Array.isArray(result.products)) throw 'offline';
    return result;
  };
  let out;
  try {
    const rows = [];
    for (const text of codes.length ? codes : [''])
      for (let page = 1, last = 1; page <= Math.min(last, MOST_PAGES); page++) {
        const { products, pagination } = await search(text, page);
        last = pagination?.total_pages ?? 1;
        for (const { default_code: name, availability: a } of products)
          if (a) rows.push([name, a.qty, a.status, a.date || 0]);
      }
    out = { state: 'ok', rows };
  } catch (error) {
    out = { state: error === 'signin' ? 'signin' : 'offline' };
  }
  await fetch('https://stock.localhost/found', {
    method: 'POST',
    body: JSON.stringify({ id, ...out }),
  });
};
