/* Photo renders that the user saved for the quote.
   The project keeps only a reference: { id, name, quote: shown in the quote, look: the design it was
   made from }. The pictures are too large for localStorage, so they are kept in IndexedDB as
   { id, src: JPEG data URL, thumb }, never change, and may be shared by copies of a project. */
import { database, isPicture } from './materials.js';
import { fingerprint } from './take-over-files.js';

const run = /* @__PURE__ */ database('cabinet-studio-renders', 'pictures');

const isId = (id) => typeof id === 'string' && /^\w{1,40}$/.test(id);

export const isRenderPicture = (p) => !!p && isId(p.id) && isPicture(p.src) && isPicture(p.thumb);

/* Renders from a file: leaves out what is not one, so that a damaged file still opens */
export const readRenders = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((r) => r && isId(r.id))
    .map((r, n) => ({
      id: r.id,
      name: String(r.name || `Render ${n + 1}`),
      quote: r.quote !== false,
      look: String(r.look ?? ''),
    }));

/* Nobody can see these in a picture: prices, texts and the limits for warnings */
const UNSEEN = {
  items: ['price', 'note', 'name', 'tr'],
  opts: ['warn', 'walk', 'pull'],
};
const without = (o, keys) =>
  Object.fromEntries(Object.entries(o).filter(([key]) => !keys.includes(key)));
/* The same text for the same values, in whatever order they were set */
const sorted = (_key, v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).toSorted(([a], [b]) => (a < b ? -1 : 1)))
    : v;

/* Changes when the kitchen looks different, and is the same again after undo. `materials` are the
   user's own photos in this project. */
export function lookOf({ items, room, walls, style, opts }, materials = []) {
  const seen = items.map((i) => without(i, UNSEEN.items)),
    drawn = without(opts, UNSEEN.opts),
    photos = materials.map(({ id, w, ratio, lay, grout, thumb }) => ({
      id,
      w,
      ratio,
      lay,
      grout,
      thumb,
    }));
  return fingerprint(JSON.stringify({ seen, room, walls, style, drawn, photos }, sorted));
}

/* Which pictures of a quote fill the width of the page; the others stand in pairs. The renders come
   first, and every pair is complete. `tight`: two large pictures have to share the first page. */
export function quoteLayout(renders, views) {
  const odd = renders % 2 === 1,
    big = Array.from({ length: renders + views }, () => false);
  if (renders) big[0] = true;
  if (renders && !odd) big[renders - 1] = true;
  /* the first page has no room for a second large picture after a pair, so a single view goes last */
  if (views % 2) big[renders ? big.length - 1 : 0] = true;
  return { big, tight: !!(big[0] && big[1]) };
}

/* ----- Storage ----- */
export const savePictures = (list) =>
  run('readwrite', (s) => {
    for (const p of list) s.put(p);
  });

/* The pictures with these ids, in the same order; undefined for one that is not on this computer */
export async function loadPictures(ids) {
  if (!ids.length) return [];
  const asked = [];
  await run('readonly', (s) => {
    for (const id of ids) asked.push(s.get(id));
  });
  return asked.map((r) => r.result);
}

/* Deletes the pictures that no text mentions. `texts` are all projects, saved and in the undo list. */
export const dropUnused = (texts) =>
  run('readwrite', (s) => {
    const all = s.getAllKeys();
    all.onsuccess = () => {
      for (const id of all.result) if (!texts.some((t) => t.includes(`"${id}"`))) s.delete(id);
    };
  });

export const isFull = (error) => error?.name === 'QuotaExceededError';
