/* The free reader: an open AI model that runs on the user's own computer with Ollama. No page leaves
   the computer and nothing costs money. The only file that talks to it; planread.js says what a
   reader is. The model copies what is written and where, planmarks.js works out the room. */
import { planFromMarks } from './planmarks.js';
import { ReadError, checkedPlan } from './planread.js';

export const MODEL = 'qwen3-vl:8b-instruct';
/* Ollama does not answer the page of the Windows app, so the app itself passes this one request on:
   apps/desktop/src-tauri/src/reader.rs. Only the app hands over private files. */
const address = () =>
  globalThis.CABINET_STUDIO_FILES
    ? 'https://reader.localhost/chat'
    : 'http://127.0.0.1:11434/api/chat';
/* Larger pictures need more memory than a graphics card of 8 GB has */
const LONG = 1600,
  MOST_WAIT = 6 * 60 * 1000;

const box = { type: 'array', items: { type: 'integer' }, minItems: 4, maxItems: 4 },
  marks = {
    type: 'array',
    items: {
      type: 'object',
      properties: { text: { type: 'string' }, bbox_2d: box },
      required: ['text', 'bbox_2d'],
    },
  };
const FORMAT = {
  type: 'object',
  properties: { room: box, texts: marks, boxes: marks },
  required: ['room', 'texts', 'boxes'],
};
const ASK = `This is a floor plan of a kitchen seen from above, drawn by hand.
"room": the bounding box of the outline of the room, the large rectangle made by the walls.
"texts": every piece of writing on the page, copied exactly, each with its bounding box. Some writing may be sideways. Do not leave any out.
"boxes": every smaller rectangle drawn inside the room (a cabinet or an appliance), with its bounding box and the writing inside it.
All bounding boxes are [x1, y1, x2, y2] from 0 to 1000.`;

export const request = (data) => ({
  model: MODEL,
  messages: [{ role: 'user', images: [data], content: ASK }],
  format: FORMAT,
  stream: false,
  /* gives the memory back soon after the last page */
  keep_alive: '30s',
  options: { temperature: 0, seed: 1, num_ctx: 6144, num_predict: 3000 },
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

async function read({ images, pages, find, signal, step = () => {} }) {
  /* the enlarged parts of a large sheet are for a reader that understands how they fit together */
  const whole = images.filter((i) => !i.part),
    out = [];
  for (const [k, i] of whole.entries()) {
    step(whole.length > 1 ? `Reading page ${k + 1} of ${whole.length}…` : 'Reading the plan…');
    const late = AbortSignal.timeout(MOST_WAIT);
    let answer, body;
    try {
      answer = await fetch(address(), {
        method: 'POST',
        body: JSON.stringify(request(await smaller(i))),
        signal: AbortSignal.any([signal, late]),
      });
      body = await answer.json().catch(() => null);
    } catch {
      if (signal.aborted) throw new ReadError('Stopped.', { stopped: true });
      if (late.aborted)
        throw new ReadError(
          'The free reader took too long. Close other programs, or use a simpler page.',
        );
      throw new ReadError(START);
    }
    if (signal.aborted) throw new ReadError('Stopped.', { stopped: true });
    out.push({ ...pageOf(answer.status, body), w: i.w, h: i.h });
  }
  return checkedPlan(planFromMarks(out, find), pages);
}

export const localReader = {
  key: null,
  before: (images) => {
    const n = images.filter((i) => !i.part).length;
    return {
      title: 'Free, and only on this computer',
      lines: [
        `The pages are read by an AI model on this computer. Nothing is sent anywhere and it costs nothing. It takes about 1 to 3 minutes for each page${n > 1 ? `, and there are ${n} pages` : ''}. The computer can be slower during that time.`,
        'It works best with a plan of one room seen from above, with the cabinet codes written inside their boxes. You check everything before the new layout is made.',
      ],
      button: 'Read the plan',
      cost: null,
    };
  },
  read,
};
