/* The small program at the address of the customer links (a Cloudflare Worker). It keeps one kitchen
   per link and gives it to anybody who has the link. Only the app, which knows the key, can make,
   change or turn off links.

   env.KITCHENS: the storage (KV). env.KEY: the key, a secret of the Worker. The page itself is made by
   `vite build --mode viewer` and served as static files (env.ASSETS). */
import { readShared } from './share.js';

export const MOST = 20 * 1024 * 1024;
const ID = /^[\w-]{22}$/;
const HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex, nofollow',
};
const say = (status, body) => Response.json(body, { status, headers: HEADERS });

/* 128 random bits: nobody finds a link by trying */
const newId = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
const digest = async (t) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
/* Takes the same time whatever is wrong with the key */
async function allowed(request, key) {
  if (!key) return false;
  const [a, b] = await Promise.all([
    digest(request.headers.get('authorization') ?? ''),
    digest('Bearer ' + key),
  ]);
  return a.reduce((n, v, k) => n | (v ^ b[k]), 0) === 0;
}
async function kitchen(request) {
  if (Number(request.headers.get('content-length')) > MOST) return { big: true };
  const text = await request.text();
  if (text.length > MOST) return { big: true };
  try {
    return { text: readShared(JSON.parse(text)) && text };
  } catch {
    return {};
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url),
      [, api, id] = pathname.match(/^\/api\/(links)(?:\/([^/]+))?$/) ?? [],
      how = request.method;
    if (!api) return env.ASSETS ? env.ASSETS.fetch(request) : say(404, { error: 'none' });
    if (how === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });
    if (id !== undefined && !ID.test(id)) return say(404, { error: 'none' });
    if (how === 'GET' && id) {
      const text = await env.KITCHENS.get(id);
      if (!text) return say(404, { error: 'none' });
      return new Response(text, { headers: { ...HEADERS, 'content-type': 'application/json' } });
    }
    if (!(await allowed(request, env.KEY))) return say(401, { error: 'key' });
    if (how === 'DELETE' && id) {
      await env.KITCHENS.delete(id);
      return say(200, { id });
    }
    if ((how === 'POST' && !id) || (how === 'PUT' && id)) {
      const { text, big } = await kitchen(request);
      if (big) return say(413, { error: 'big' });
      if (!text) return say(400, { error: 'kitchen' });
      /* a link that was turned off stays off */
      if (id && !(await env.KITCHENS.get(id))) return say(404, { error: 'none' });
      const at = id ?? newId();
      await env.KITCHENS.put(at, text);
      return say(id ? 200 : 201, { id: at });
    }
    return say(405, { error: 'method' });
  },
};
