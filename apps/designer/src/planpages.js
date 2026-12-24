/* Turns the files of a plan into pictures: one for each page, for the screen and for the AI.
   PDF pages are drawn here instead of being sent as PDF, because the AI service looks at pictures
   in a higher resolution, which handwriting needs. */
import { shapesOf } from './planlines.js';
import { textsOf } from './planmarks.js';

const LONG = 2576, // the longest side the AI service looks at
  AREA = 4784 * 28 * 28; // and the most pixels
export const MOST_PAGES = 20;
const MOST_BYTES = 80e6, // as sent; the service takes up to 128 MB
  MOST_FILE = 200e6,
  /* Sheets larger than 11 x 17 inches also go in four enlarged parts */
  SHEET = 17.5 * 72,
  HUGE = 30e6;

const CODE = /^\s*(?:W|B|DB|SB|FSB|LS|LSB|BBC|U|UC|PC|DW|V|VSB|VSD)[A-Z]{0,2} ?\d{2}/i;

export class PageError extends Error {}

const fitted = (w, h, most = Infinity) =>
  Math.min(LONG / Math.max(w, h), Math.sqrt(AREA / (w * h)), most);

function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  return [c, g];
}
/* Not toBlob: Chromium runs that when it has nothing else to do, and on a busy computer it was seen
   never to come back. */
function jpeg(c) {
  const [head, data] = c.toDataURL('image/jpeg', 0.88).split(','),
    size = { w: c.width, h: c.height };
  c.width = c.height = 0;
  if (!head.includes('image/jpeg') || !data)
    throw new PageError('This page is too large for this computer.');
  return { data, ...size };
}
const urlOf = ({ data }) =>
  URL.createObjectURL(
    new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }),
  );

let pdfjs;
async function pdfTools() {
  if (!pdfjs) {
    const [m, worker] = await Promise.all([
      import('pdfjs-dist/legacy/build/pdf.min.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ]);
    m.GlobalWorkerOptions.workerSrc = worker.default;
    pdfjs = m;
  }
  return pdfjs;
}

async function openPdf(file) {
  const lib = await pdfTools();
  let doc;
  try {
    doc = await lib.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      /* scans use these; they are part of the app, see vite.config.js */
      wasmUrl: new URL('pdf/', document.baseURI).href,
      useWasm: false,
      disableWorkerRendering: true,
      verbosity: 0,
    }).promise;
  } catch (e) {
    throw new PageError(
      e?.name === 'PasswordException'
        ? `${file.name} is locked with a password. Save a copy without a password and use that.`
        : `${file.name} could not be opened. The file may be damaged.`,
    );
  }
  return Array.from({ length: doc.numPages }, (_, k) => ({
    /* how many cabinet codes are on the page, when it is not a scan */
    async codes() {
      const { items } = await (await doc.getPage(k + 1)).getTextContent();
      return items.filter((i) => CODE.test(i.str)).length;
    },
    /* the writing and where it is, the way up that the user chose */
    async texts(turn) {
      const page = await doc.getPage(k + 1),
        view = page.getViewport({ scale: 1, rotation: page.rotate + turn }),
        { items } = await page.getTextContent();
      return textsOf(
        items
          .filter((i) => i.str?.trim())
          .map(({ str, width, height, transform: [a, b, c, d, x, y] }) => {
            const along = Math.hypot(a, b) || 1,
              up = Math.hypot(c, d) || 1,
              [p, q, from, run] = [
                [0, 0],
                [(a / along) * width + (c / up) * height, (b / along) * width + (d / up) * height],
                [0, 0],
                [a / along, b / along],
              ].map(([e, f]) => view.convertToViewportPoint(x + e, y + f));
            return {
              text: str,
              up: Math.abs(run[1] - from[1]) > Math.abs(run[0] - from[0]),
              box: [
                Math.min(p[0], q[0]),
                Math.min(p[1], q[1]),
                Math.max(p[0], q[0]),
                Math.max(p[1], q[1]),
              ],
            };
          }),
        view.width,
        view.height,
      );
    },
    /* the outlines and texts for planlines.js */
    async lines(turn) {
      const page = await doc.getPage(k + 1),
        view = page.getViewport({ scale: 1, rotation: page.rotate + turn }),
        [{ fnArray, argsArray }, { items }] = await Promise.all([
          page.getOperatorList(),
          page.getTextContent(),
        ]);
      return {
        shapes: shapesOf({ fn: fnArray, args: argsArray, OPS: pdfjs.OPS, base: view.transform }),
        texts: items
          .filter((i) => i.str?.trim())
          .map(({ str, width, transform: [a, b, , , x, y] }) => {
            const long = Math.hypot(a, b) || 1,
              half = width / 2,
              from = view.convertToViewportPoint(x, y),
              to = view.convertToViewportPoint(x + (a / long) * width, y + (b / long) * width);
            return {
              text: str,
              at: half ? [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] : from,
              turn:
                Math.round((Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI / 90) *
                90,
            };
          }),
      };
    },
    async size(turn) {
      const p = await doc.getPage(k + 1),
        v = p.getViewport({ scale: 1, rotation: p.rotate + turn });
      return { w: v.width, h: v.height, big: Math.max(v.width, v.height) > SHEET, most: Infinity };
    },
    async draw(turn, scale) {
      const page = await doc.getPage(k + 1),
        viewport = page.getViewport({ scale, rotation: page.rotate + turn }),
        [canvas] = canvasOf(viewport.width, viewport.height);
      /* `print` draws at once. The default waits for the screen, forever in a minimized window. */
      await page.render({ canvas, viewport, intent: 'print' }).promise;
      page.cleanup();
      return canvas;
    },
  }));
}

async function openPicture(file) {
  let img;
  try {
    img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new PageError(
      /\.hei[cf]$/i.test(file.name)
        ? `${file.name} is an iPhone photo in a format this app cannot open. Send it to yourself as JPG, or take a screenshot of it.`
        : `${file.name} could not be opened. Use a PDF, JPG or PNG file.`,
    );
  }
  const flat = (turn) => (turn % 180 ? [img.height, img.width] : [img.width, img.height]);
  return [
    {
      async size(turn) {
        const [w, h] = flat(turn);
        return { w, h, big: w * h > HUGE, most: 1 };
      },
      async draw(turn, scale) {
        const [w, h] = flat(turn),
          [canvas, g] = canvasOf(w * scale, h * scale);
        g.translate(canvas.width / 2, canvas.height / 2);
        g.rotate((turn * Math.PI) / 180);
        g.scale(scale, scale);
        g.drawImage(img, -img.width / 2, -img.height / 2);
        return canvas;
      },
    },
  ];
}

const PARTS = [
  ['top left', 0, 0],
  ['top right', 1, 0],
  ['bottom left', 0, 1],
  ['bottom right', 1, 1],
];
/* Draws a page the way up that the user chose */
export async function drawPage(p) {
  const s = await p.source.size(p.turn),
    scale = fitted(s.w, s.h, s.most),
    full = jpeg(await p.source.draw(p.turn, scale)),
    parts = [];
  if (s.big) {
    /* the parts overlap, so that nothing is cut in two */
    const share = 0.55,
      more = fitted(s.w * share, s.h * share, s.most),
      sheet = await p.source.draw(p.turn, more);
    for (const [name, a, b] of PARTS) {
      const [c, g] = canvasOf(sheet.width * share, sheet.height * share);
      g.drawImage(sheet, -a * (sheet.width - c.width), -b * (sheet.height - c.height));
      parts.push({ ...jpeg(c), part: name });
    }
    sheet.width = sheet.height = 0;
  }
  full.texts = (await p.source.texts?.(p.turn).catch(() => null)) ?? [];
  p.lines = p.codes > 2 ? await p.source.lines(p.turn).catch(() => null) : null;
  p.exact = undefined;
  if (p.url) URL.revokeObjectURL(p.url);
  Object.assign(p, { url: urlOf(full), images: [full, ...parts] });
  return p;
}

/* The pages of the files, in order. `have` = how many pages there are already. */
export async function openFiles(files, have = 0) {
  const pages = [];
  for (const file of files) {
    if (file.size > MOST_FILE) throw new PageError(`${file.name} is too large (more than 200 MB).`);
    if (!file.size) throw new PageError(`${file.name} is empty.`);
    const sources =
      file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
        ? await openPdf(file)
        : await openPicture(file);
    if (have + pages.length + sources.length > MOST_PAGES)
      throw new PageError(
        `That is more than ${MOST_PAGES} pages. Use only the pages that show this room.`,
      );
    for (const source of sources)
      try {
        pages.push(
          await drawPage({
            name: file.name,
            source,
            turn: 0,
            codes: (await source.codes?.().catch(() => 0)) ?? 0,
          }),
        );
      } catch (e) {
        throw e instanceof PageError
          ? e
          : new PageError(`A page of ${file.name} could not be shown. The file may be damaged.`);
      }
  }
  return pages;
}

/* All pictures of the pages, ready to send */
export function toSend(pages) {
  const all = pages.flatMap((p, k) => p.images.map((i) => ({ ...i, page: k + 1 })));
  if (all.reduce((s, i) => s + i.data.length, 0) > MOST_BYTES)
    throw new PageError('These pages are too large to send together. Take some pages out.');
  return all;
}
