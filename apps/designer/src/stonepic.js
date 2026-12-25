/* Draws the large pictures of the countertops in the background, with several workers at the same time, so
   that the window stays usable. What is in them is in stones.js. */
import { rows } from './stones.js';
import StoneWorker from './stoneworker.js?worker&inline';

const MANY = Math.max(1, Math.min(5, (navigator.hardwareConcurrency ?? 2) - 2)),
  STEP = 128,
  jobs = [];
let pool = [],
  rest;

const next = (w) => {
  while (jobs[0]?.over()) jobs.shift().ok(null);
  w.job = jobs.shift();
  if (w.job) w.postMessage(w.job.data);
  else if (pool.every((q) => !q.job)) {
    clearTimeout(rest);
    rest = setTimeout(stop, 20000);
  }
};
const stop = () => {
  for (const w of pool) w.terminate();
  pool = [];
};
/* Where workers are not allowed: here, with a pause after every part */
async function alone() {
  while (jobs.length) {
    const j = jobs.shift();
    j.ok(j.over() ? null : rows(...j.data));
    await new Promise((ok) => setTimeout(ok));
  }
}
function start() {
  clearTimeout(rest);
  try {
    while (pool.length < MANY) {
      const w = new StoneWorker();
      w.onmessage = ({ data }) => {
        w.job?.ok(data);
        next(w);
      };
      w.onerror = (e) => {
        e.preventDefault();
        jobs.unshift(...pool.flatMap((q) => q.job ?? []));
        stop();
        alone();
      };
      pool.push(w);
    }
    for (const w of pool) if (!w.job) next(w);
  } catch {
    stop();
    alone();
  }
}

/* Canvas c gets the picture of stone id. over(): it is not needed any more. True when all of it is there. */
export async function drawStone(id, c, over) {
  const { width: w, height: h } = c,
    g = c.getContext('2d', { willReadFrequently: true }),
    parts = [];
  for (let y = 0; y < h; y += STEP) {
    const y1 = Math.min(h, y + STEP);
    parts.push(
      new Promise((ok) => jobs.push({ data: [id, w, h, y, y1], over, ok })).then((a) => {
        if (a) g.putImageData(new ImageData(a, w, y1 - y), 0, y);
        return !!a;
      }),
    );
  }
  start();
  return (await Promise.all(parts)).every(Boolean);
}
