/* The free reader: an open AI model that runs on the user's own computer with Ollama. No page leaves
   the computer and nothing costs money. The only file that talks to it; planread.js says what a
   reader is. The model copies what is written and where, planmarks.js works out the room. */
import { enough, planFromMarks } from './planmarks.js';
import { ReadError, checkedPlan } from './planread.js';

export const MODEL = 'qwen3-vl:8b-instruct';
/* Ollama does not answer the page of the Windows app, so the app itself passes this one request on:
   apps/desktop/src-tauri/src/reader.rs. Only the app hands over private files. */
const address = () =>
  globalThis.CABINET_STUDIO_FILES
    ? 'https://reader.localhost/chat'
    : 'http://127.0.0.1:11434/api/chat';
/* A picture of 1600 and more room for the answer were read no better, and took almost twice as long: a
   graphics card of 8 GB has too little memory for them. `num_gpu` stays out: when other programs use the
   card, forcing the whole model onto it can take three times as long. */
const LONG = 1280,
  MOST_WAIT = 6 * 60 * 1000;

const box = { type: 'array', items: { type: 'integer' }, minItems: 4, maxItems: 4 },
  marks = {
    type: 'array',
    items: {
      type: 'object',
      properties: { t: { type: 'string' }, b: box },
      required: ['t', 'b'],
    },
  },
  boxes = { type: 'array', items: box };
/* Short names and no spaces: every letter of the answer takes time */
const SHAPE =
  'All bounding boxes are [x1,y1,x2,y2] from 0 to 1000. Answer with compact JSON on one line, without spaces or line breaks.';
const FORMAT = {
  type: 'object',
  properties: { room: box, texts: marks, boxes },
  required: ['room', 'texts', 'boxes'],
};
const ASK = `This is a floor plan of a kitchen seen from above, drawn by hand.
"room": the bounding box of the outline of the room, the large rectangle made by the walls.
"texts": every piece of writing on the page, copied exactly as "t", each with its bounding box "b". Some writing may be sideways. Do not leave any out.
"boxes": the bounding box of every smaller rectangle drawn inside the room (a cabinet or an appliance).
${SHAPE}`;

/* For a page whose writing the PDF gives away: exact, and the answer is a quarter as long */
const BOXES = {
  type: 'object',
  properties: { room: box, boxes },
  required: ['room', 'boxes'],
};
const ASK_BOXES = `This is a floor plan of a kitchen seen from above.
"room": the bounding box of the outline of the room, the large rectangle made by the walls.
"boxes": the bounding box of every smaller rectangle drawn inside the room (a cabinet or an appliance).
${SHAPE}`;

export const request = (data, known = false) => ({
  model: MODEL,
  messages: [{ role: 'user', images: [data], content: known ? ASK_BOXES : ASK }],
  format: known ? BOXES : FORMAT,
  stream: false,
  /* gives the memory back soon after the last page */
  keep_alive: '30s',
  options: { temperature: 0, seed: 1, num_ctx: 4096, num_predict: 2500 },
});

const START =
  'The free reader is not running. Open Ollama from the Windows start menu, wait a moment, and try again. If it is not on this computer yet, install it from ollama.com.';

/* The answer for one page, or a ReadError that says what to do */
export function pageOf(status, body) {
  if (status === 404)
    throw new ReadError(
      `The reader has no AI model yet. Open PowerShell, run "ollama pull ${MODEL}" once (about 6 GB), and try again.`,
    );
  if (status === 502 || status === 403) throw new ReadError(START);
  if (status !== 200)
    throw new ReadError(
      /memory/i.test(String(body?.error))
        ? 'There is not enough free memory for the reader. Close other programs, and any 3D photo that is being made, then try again.'
        : 'The free reader could not read this page. Try again, or use a sharper picture.',
    );
  if (body?.done_reason === 'length')
    throw new ReadError(
      'There is too much on one page for the free reader. Use a part of the page.',
    );
  try {
    const p = JSON.parse(body.message.content);
    if (p && typeof p === 'object') return p;
  } catch {
    /* the same message as for an empty answer */
  }
  throw new ReadError('The answer of the free reader was not usable. Try again.');
}

/* The answer in the shape that planmarks.js wants */
export function marksOf(got, texts) {
  const list = (v) => (Array.isArray(v) ? v : []);
  return {
    room: got.room,
    texts: texts ?? list(got.texts).map((q) => ({ text: q?.t, bbox_2d: q?.b })),
    boxes: list(got.boxes).map((b) => ({ text: '', bbox_2d: b })),
  };
}

/* The page as a JPEG that is not larger than the reader can take */
async function smaller({ data, w, h }) {
  const s = LONG / Math.max(w, h);
  if (s >= 1) return data;
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)),
    img = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' })),
    c = document.createElement('canvas');
  c.width = Math.round(w * s);
  c.height = Math.round(h * s);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c.toDataURL('image/jpeg', 0.9).split(',')[1];
}

/* How long the last page took on this computer, for the percentage while the next one is read */
const PACE = 'kd.readpace';
function pace(ms) {
  try {
    if (ms) localStorage.setItem(PACE, String(Math.round(ms)));
    return Number(localStorage.getItem(PACE)) || 90_000;
  } catch {
    return 90_000;
  }
}
/* The share that is done after `ms`. It is a guess, so it slows down and never says that it is ready. */
export const guess = (ms, usual) => {
  const t = ms / usual;
  return t < 0.8 ? t : 0.8 + 0.19 * (1 - Math.exp((0.8 - t) * 2));
};

async function read({ images, pages, plan, find, signal, step = () => {} }) {
  /* the enlarged parts of a large sheet are for a reader that understands how they fit together */
  const all = images.filter((i) => !i.part),
    /* the plan first: without it the other pages are of no use */
    whole = [...all.filter((i) => i.page === plan), ...all.filter((i) => i.page !== plan)],
    lost = [],
    out = [];
  for (const [k, i] of whole.entries()) {
    const known = !!i.texts && enough(i.texts, find),
      start = Date.now(),
      usual = pace(),
      tell = () => {
        const part = guess(Date.now() - start, usual),
          all = (k + part) / whole.length;
        step(
          `${whole.length > 1 ? `Reading page ${k + 1} of ${whole.length}` : 'Reading the plan'}: about ${Math.round(all * 100)}%`,
          all,
        );
      };
    tell();
    const clock = setInterval(tell, 1000);
    const late = AbortSignal.timeout(MOST_WAIT);
    let answer, body, failed;
    try {
      answer = await fetch(address(), {
        method: 'POST',
        body: JSON.stringify(request(await smaller(i), known)),
        signal: AbortSignal.any([signal, late]),
      });
      body = await answer.json().catch(() => null);
    } catch {
      if (signal.aborted) throw new ReadError('Stopped.', { stopped: true });
      failed = new ReadError(
        late.aborted
          ? 'The free reader took too long. Close other programs, or use a simpler page.'
          : START,
      );
    } finally {
      clearInterval(clock);
    }
    if (signal.aborted) throw new ReadError('Stopped.', { stopped: true });
    let got;
    try {
      if (failed) throw failed;
      got = pageOf(answer.status, body);
    } catch (e) {
      /* one bad page never costs the pages that were read already */
      if (!out.length) throw e;
      lost.push({
        page: i.page,
        text: `Page ${i.page} could not be read, so its notes are missing.`,
      });
      continue;
    }
    out.push({ ...marksOf(got, known ? i.texts : null), w: i.w, h: i.h, page: i.page });
    pace(Date.now() - start);
  }
  const found = planFromMarks(out, find, plan);
  found.doubts.push(...lost);
  return checkedPlan(found, pages);
}

export const localReader = {
  key: null,
  before: (images) => {
    const n = images.filter((i) => !i.part).length;
    return {
      title: 'Free, and only on this computer',
      lines: [
        `The pages are read by an AI model on this computer. Nothing is sent anywhere and it costs nothing. It takes about 1 to 2 minutes for each page${n > 1 ? `, and there are ${n} pages` : ''}. The computer can be slower during that time.`,
        'It works best with a plan of one room seen from above, with the cabinet codes written inside their boxes. You check everything before the new layout is made.',
      ],
      button: 'Read the plan',
      cost: null,
    };
  },
  read,
};
