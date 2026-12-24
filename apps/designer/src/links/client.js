/* Talks to the address of the customer links (worker.js). Pure but for `fetch`; unit-tested. */

/* The setup code is the address and the key in one text: https://name.workers.dev#key */
export function readSetup(text) {
  try {
    const u = new URL(String(text).trim()),
      key = u.hash.slice(1),
      here = u.protocol === 'http:' && u.hostname === 'localhost';
    if ((u.protocol !== 'https:' && !here) || !/^[\w-]{20,200}$/.test(key)) return null;
    return { url: u.origin, key };
  } catch {
    return null;
  }
}
export const linkOf = (setup, id) => `${setup.url}/k/${id}`;

const WHY = {
  401: 'The setup code is not right any more. Paste the new one.',
  404: 'This link was turned off before.',
  413: 'Your own photos in this kitchen are too large for a link.',
};
export class LinkError extends Error {
  constructor(status) {
    super(
      WHY[status] ??
        (status
          ? 'The link service did not accept this kitchen.'
          : 'No connection. Check the internet and try again.'),
    );
    this.status = status;
  }
}
async function ask(setup, method, id, body, get) {
  let r;
  try {
    r = await get(`${setup.url}/api/links${id ? '/' + id : ''}`, {
      method,
      headers: {
        authorization: 'Bearer ' + setup.key,
        ...(body && { 'content-type': 'application/json' }),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new LinkError(0);
  }
  if (!r.ok) throw new LinkError(r.status);
  return (await r.json()).id;
}
/* Makes a link, or puts the kitchen as it is now behind link `id`. Gives the id. */
export const sendKitchen = (setup, kitchen, id, get = fetch) =>
  ask(setup, id ? 'PUT' : 'POST', id, kitchen, get);
export const turnOff = (setup, id, get = fetch) => ask(setup, 'DELETE', id, null, get);
