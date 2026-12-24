/* The address of the customer links on this computer, for tests: node links/serve.mjs <port>
   The same Worker as on the internet, with a storage that forgets everything when it stops. */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import worker from '../src/links/worker.js';

const port = Number(process.argv[2] ?? 4176),
  /* node links/serve.mjs <port> <folder>: another build of the page, to compare */
  page = process.argv[3]
    ? pathToFileURL(resolve(process.argv[3]) + '/')
    : new URL('../dist/viewer/', import.meta.url),
  kept = new Map(),
  TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.gltf': 'model/gltf+json',
  };
const env = {
  KEY: 'test-key-only-for-this-computer',
  KITCHENS: {
    get: async (id) => kept.get(id) ?? null,
    put: async (id, text) => void kept.set(id, text),
    delete: async (id) => void kept.delete(id),
  },
  ASSETS: {
    /* like Cloudflare: an address without a file gets the page */
    async fetch({ url }) {
      const { pathname } = new URL(url),
        name = /^\/(assets\/[\w.-]+|favicon\.svg)$/.exec(pathname)?.[1] ?? 'index.html';
      return new Response(await readFile(new URL(name, page)), {
        headers: { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream' },
      });
    },
  },
};

createServer(async (req, res) => {
  try {
    const body = [];
    for await (const part of req) body.push(part);
    const answer = await worker.fetch(
      new Request(`http://localhost:${port}${req.url}`, {
        method: req.method,
        headers: Object.entries(req.headers).map(([k, v]) => [k, String(v)]),
        ...(body.length && { body: Buffer.concat(body) }),
      }),
      env,
    );
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    res.end(Buffer.from(await answer.arrayBuffer()));
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
}).listen(port, 'localhost', () => console.log(`http://localhost:${port}`));
