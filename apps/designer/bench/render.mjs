/* Measures the photo render and saves its pictures. Not part of the app or of the checks.

   node apps/designer/bench/render.mjs --url http://localhost:5340 --out some/folder
     [--scenes sample,twotone,bath] [--q fast,good,best] [--time day,night] [--runs 3]
     [--view best|wall|mine] [--decor 1|0] [--profile folder] [--args "--some-edge-flag"]

   The server must be a dev server (`pnpm dev`), because the page's modules are read directly.
   Shaders are kept in the profile folder: a new folder measures the first render on a computer.
   Close everything else that uses the graphics card first. */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

const { values: o } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:5173' },
    out: { type: 'string', default: 'bench-out' },
    scenes: { type: 'string', default: 'sample,twotone,bath' },
    q: { type: 'string', default: 'good' },
    time: { type: 'string', default: 'day' },
    view: { type: 'string', default: 'best' },
    decor: { type: 'string', default: '1' },
    runs: { type: 'string', default: '1' },
    profile: { type: 'string', default: join(tmpdir(), 'cabinet-studio-bench') },
    /* wait while one of these programs runs; a row that overlapped with it says shared: true */
    unless: { type: 'string', default: '' },
    args: { type: 'string', default: '' },
    /* do not wait for a quiet graphics card: for looking at pictures, not for times */
    now: { type: 'boolean', default: false },
    log: { type: 'boolean', default: false },
  },
});
const list = (s) => s.split(',').filter(Boolean);

const sh = (file, args) => {
  try {
    return execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
};
/* Share of the graphics card in use, or null when it is not an NVIDIA card */
const busy = () => {
  const v = sh('nvidia-smi', ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits']);
  return v === null ? null : Number(v);
};
/* A program that needs the graphics card is running, such as a local language model */
const shared = () => {
  const names = o.unless.split(',').filter(Boolean);
  return names.some((n) =>
    sh('tasklist', ['/FO', 'CSV', '/NH', '/FI', `IMAGENAME eq ${n}`])?.includes(n),
  );
};
const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
/* Waits until the graphics card has had nothing to do for a while */
async function quiet() {
  for (let calm = 0; calm < 4;) {
    calm = !shared() && (busy() ?? 0) < 20 ? calm + 1 : 0;
    await nap(calm ? 400 : 3000);
  }
}

const scenes = JSON.parse(await readFile(new URL('scenes.json', import.meta.url), 'utf8'));
await mkdir(o.out, { recursive: true });
const browser = await chromium.launchPersistentContext(o.profile, {
  channel: 'msedge',
  headless: true,
  viewport: { width: 1500, height: 950 },
  args: ['--enable-gpu', ...o.args.split(' ').filter(Boolean)],
});
const page = browser.pages()[0] ?? (await browser.newPage());
page.on('pageerror', (e) => console.log('page error:', e.message));
page.on('console', (m) => {
  if (o.log || m.type() === 'error') console.log(m.type(), m.text());
});
/* the module the page itself uses: after an edit the dev server adds a number to its address */
await page.addInitScript(() => {
  globalThis.coreUrl = () =>
    performance.getEntriesByType('resource').find((r) => /src.core\.js/.test(r.name)).name;
});
const rows = [];
/* all scenes once, then all again, so that a slow minute does not hit one scene only */
for (let run = 1; run <= Number(o.runs); run++)
  for (const scene of list(o.scenes))
    for (const time of list(o.time))
      for (const q of list(o.q)) {
        await page.goto(o.url);
        await page.evaluate(
          ([p, options]) => {
            localStorage.setItem('kd.projects', JSON.stringify({ [p.id]: p }));
            localStorage.setItem('kd.last', JSON.stringify(p.id));
            localStorage.setItem('kd.render', JSON.stringify(options));
          },
          [scenes[scene], { view: o.view, time, q, decor: o.decor === '1' }],
        );
        await page.reload();
        await page.evaluate(async () => {
          const { K } = await import(globalThis.coreUrl());
          await K.ready;
        });
        if (!o.now) await quiet();
        const at = await page.evaluate(async () => {
          const { K } = await import(globalThis.coreUrl()),
            t0 = performance.now(),
            at = {};
          performance.clearMarks();
          let gap = 0,
            last = t0;
          const beat = setInterval(() => {
            const t = performance.now();
            gap = Math.max(gap, t - last);
            last = t;
          }, 10);
          document.querySelector('[data-act=render]').click();
          await new Promise((ok) => {
            const look = () => {
              const s = document.querySelector('#pts')?.textContent ?? '';
              const k = s.startsWith('Setting up')
                ? 'lights'
                : s.startsWith('Calculating')
                  ? 'first'
                  : s.startsWith('Done')
                    ? 'done'
                    : s.startsWith('Could not')
                      ? 'failed'
                      : null;
              if (k && !(k in at)) at[k] = performance.now() - t0;
              if (/preview/.test(s)) at.preview ??= performance.now() - t0;
              if (k === 'done' || k === 'failed') {
                at.text = s;
                ok();
              } else setTimeout(look, 10);
            };
            look();
          });
          clearInterval(beat);
          at.freeze = gap;
          for (const m of performance.getEntriesByType('mark'))
            at['m:' + m.name] = m.startTime - t0;
          for (const [k, v] of Object.entries(at)) if (typeof v === 'number') at[k] = Math.round(v);
          Object.assign(at, K.view.job.info?.());
          return at;
        });
        const name = `${scene}-${time}-${q}`;
        if (run === 1) {
          const src = await page.evaluate(async () => {
            const { K } = await import(globalThis.coreUrl());
            return K.view.renderImage('image/png');
          });
          await writeFile(join(o.out, name + '.png'), Buffer.from(src.split(',')[1], 'base64'));
        }
        const row = { scene, time, q, run, shared: shared(), ...at };
        rows.push(row);
        await writeFile(join(o.out, 'times.json'), JSON.stringify(rows, null, 1));
        console.log(JSON.stringify(row));
      }
await browser.close();
