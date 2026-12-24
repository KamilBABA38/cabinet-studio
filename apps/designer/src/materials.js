/* The user's own countertops, tiles and floors, made from photos.
   They are shared by all projects and kept in IndexedDB, because photos are too large for
   localStorage. A project refers to one as 'u:<id>', and a saved project file carries its photos.

   { id, name, kind: 'counter' | 'splash' | 'floor', or 'view' for a picture
     outside the windows (outside.js), src: JPEG data URL, thumb, ratio: height / width,
     w: inches the photo covers from left to right,
     lay: 'sheet' (a surface) | 'grid' | 'brick' (the photo shows one tile), grout: colour } */

export const MATS = new Map();
export const GROUT = 0.125;

/* A database with one store. The returned function does `work` on the store in one transaction. */
export const database = (name, store) => (mode, work) =>
  new Promise((ok, no) => {
    const o = indexedDB.open(name, 1);
    o.onupgradeneeded = () => o.result.createObjectStore(store, { keyPath: 'id' });
    o.onerror = () => no(o.error);
    o.onsuccess = () => {
      const t = o.result.transaction(store, mode),
        r = work(t.objectStore(store));
      t.oncomplete = () => {
        o.result.close();
        ok(r?.result);
      };
      t.onabort = () => {
        o.result.close();
        no(t.error);
      };
    };
  });
const run = /* @__PURE__ */ database('cabinet-studio', 'materials');
export const isPicture = (src) =>
  typeof src === 'string' && /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(src);
export const isMaterial = (m) =>
  !!m &&
  typeof m.id === 'string' &&
  /^\w{1,40}$/.test(m.id) &&
  ['counter', 'splash', 'floor', 'view'].includes(m.kind) &&
  isPicture(m.src) &&
  isPicture(m.thumb) &&
  m.w > 0 &&
  m.ratio > 0;
export async function loadMaterials() {
  for (const m of await run('readonly', (s) => s.getAll())) if (isMaterial(m)) MATS.set(m.id, m);
}
export async function saveMaterial(m) {
  await run('readwrite', (s) => s.put(m));
  MATS.set(m.id, m);
}
export async function removeMaterial(id) {
  await run('readwrite', (s) => s.delete(id));
  MATS.delete(id);
}

export const loadImage = (src) =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error('This picture could not be read.'));
    i.src = src;
  });
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
/* Cuts out crop { x, y, w, h } (parts of 1) and makes it a sensible size */
export function cutPhoto(img, crop, max = 1600, small = 96) {
  const W = img.naturalWidth * crop.w,
    H = img.naturalHeight * crop.h,
    size = (m) => {
      const k = Math.min(1, m / Math.max(W, H)),
        c = canvas(W * k, H * k),
        g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high';
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(
        img,
        img.naturalWidth * crop.x,
        img.naturalHeight * crop.y,
        W,
        H,
        0,
        0,
        c.width,
        c.height,
      );
      return c.toDataURL('image/jpeg', 0.9);
    };
  return { src: size(max), thumb: size(small), ratio: H / W };
}
/* Inches one repeat of the finished pattern covers */
export function repeat(m) {
  const h = m.w * m.ratio;
  if (m.lay === 'grid') return [m.w + GROUT, h + GROUT];
  if (m.lay === 'brick') return [m.w + GROUT, 2 * (h + GROUT)];
  return [2 * m.w, 2 * h];
}
/* One repeat of the pattern. A surface is mirrored both ways so that its edges always meet. */
export function pattern(m, img, max = 2048) {
  const [w, h] = repeat(m),
    k = Math.min(max / Math.max(w, h), (2 * img.naturalWidth) / m.w),
    c = canvas(w * k, h * k),
    g = c.getContext('2d', { willReadFrequently: true }),
    X = c.width / w,
    Y = c.height / h,
    ih = m.w * m.ratio;
  g.imageSmoothingQuality = 'high';
  if (m.lay === 'grid' || m.lay === 'brick') {
    g.fillStyle = m.grout || '#d9d7d1';
    g.fillRect(0, 0, c.width, c.height);
    const tile = (x, y) =>
      g.drawImage(img, (x + GROUT / 2) * X, (y + GROUT / 2) * Y, m.w * X, ih * Y);
    tile(0, 0);
    if (m.lay === 'brick') {
      tile(-w / 2, ih + GROUT);
      tile(w / 2, ih + GROUT);
    }
    return c;
  }
  for (const sx of [1, -1])
    for (const sy of [1, -1]) {
      g.setTransform(sx, 0, 0, sy, sx < 0 ? c.width : 0, sy < 0 ? c.height : 0);
      g.drawImage(img, 0, 0, c.width / 2, c.height / 2);
    }
  return c;
}
