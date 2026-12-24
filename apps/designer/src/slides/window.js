/* The window "PowerPoint": what goes into the presentation, and the pictures for it. Loaded on the first
   click. core.js passes in what it needs from the app:
   { modal(html), close, toast, esc, download(name, data, type), get(key), set(key, value),
     ready(): ends when the 3D part is loaded or failed, view(): the 3D view or null,
     about(): { file, name, customer, company, phone, logo, missing: how many items have no price },
     pictures(): [{ id, name, render, on, old, camera }], load(ids): the saved renders,
     drawings(): { plan, walls: [{ name, svg, box: [x, y, w, h] }] },
     finishes(): [{ part, name, detail, look: CSS background }], cabinets(), totals() }
   Everything is made on this computer. */
import { loadImage } from '../materials.js';
import { deckOf, SCREEN } from './deck.js';
import { clean, pptx } from './pptx.js';

const TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
/* Name, text, and whether it is ticked the first time. The price is never remembered. */
const PARTS = [
  ['plan', 'Floor plan', 'With sizes', true],
  ['walls', 'Walls', 'Every wall with cabinets, with sizes', true],
  ['finishes', 'Finishes', 'Colors, countertop, tiles, floor, paint and handles', true],
  ['cabinets', 'Cabinet list', 'Codes, sizes and quantities. No prices', false],
  ['total', 'Price', 'The total as on the quote', false],
];
const SVG = 'http://www.w3.org/2000/svg';
const $ = (s) => document.querySelector(s);

/* ----- Pictures ----- */
/* A picture with its size, as a PNG or JPEG: PowerPoint does not know every other kind */
async function measured(src) {
  const i = await loadImage(src),
    p = { src, w: i.naturalWidth, h: i.naturalHeight };
  if (/^data:image\/(png|jpeg);/.test(src)) return p;
  const c = Object.assign(document.createElement('canvas'), { width: p.w, height: p.h });
  c.getContext('2d').drawImage(i, 0, 0);
  return { ...p, src: c.toDataURL('image/png') };
}
/* An SVG element on a canvas. It is `w` pixels wide on the slide, and drawn `sharp` times as fine. */
async function paint(svg, w, h, sharp) {
  svg.setAttribute('width', w);
  svg.setAttribute('height', h);
  const text = clean(new XMLSerializer().serializeToString(svg)),
    i = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text)),
    c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = Math.round(w * sharp);
  c.height = Math.round(h * sharp);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(i, 0, 0, c.width, c.height);
  return c;
}
/* The styles of the page, for a drawing that stands on its own. In there nothing asks for the dark
   colours, so it looks as on paper. */
const styles = () =>
  [...document.styleSheets].flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join('\n');
/* The part of a canvas that is not white, as [left, top, right, bottom], or null */
function inked(c) {
  const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  let [l, t, r, b] = [c.width, c.height, -1, -1];
  for (let y = 0, n = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++, n += 4)
      if (data[n] < 250 || data[n + 1] < 250 || data[n + 2] < 250) {
        l = Math.min(l, x);
        r = Math.max(r, x);
        t = Math.min(t, y);
        b = y;
      }
  return r < 0 ? null : [l, t, r + 1, b + 1];
}
/* svg: the drawing as in the app, box: where it is. The empty paper around it is left out, so that it
   is as large as possible on its slide. */
async function drawn({ svg, box, ...rest }, css) {
  const e = document.createElementNS(SVG, 'svg'),
    show = (b) => e.setAttribute('viewBox', b.join(' '));
  e.setAttribute('class', 'dw');
  e.innerHTML = svg;
  const style = document.createElementNS(SVG, 'style');
  style.textContent = css;
  e.prepend(style);
  show(box);
  let [x, y, w, h] = box;
  const ink = inked(await paint(e, w * 2, h * 2, 1));
  if (ink) {
    const [l, t, r, b] = ink.map((v) => v / 2);
    [x, y, w, h] = [x + l - 1, y + t - 1, r - l + 2, b - t + 2];
    show([x, y, w, h]);
  }
  /* as large as it can be on a slide, at 96 pixels an inch */
  const k = 96 * Math.min(12.1 / w, 6.5 / h);
  return { ...rest, src: (await paint(e, w * k, h * k, 2.4)).toDataURL('image/png'), w, h };
}
async function swatch({ look, ...rest }) {
  if (/^#[\da-f]{6}$/i.test(look)) return { ...rest, color: look };
  const e = document.createElementNS(SVG, 'svg'),
    f = document.createElementNS(SVG, 'foreignObject'),
    d = document.createElement('div');
  f.setAttribute('width', '100%');
  f.setAttribute('height', '100%');
  d.style.cssText = 'width:100%;height:100%';
  d.style.background = look;
  f.append(d);
  e.append(f);
  return { ...rest, src: (await paint(e, 170, 72, 2.5)).toDataURL('image/png') };
}

export function slidesWindow(app) {
  const { esc } = app;
  let turn = 0;

  function show() {
    const kept = app.get('slides') ?? {},
      list = app.pictures(),
      { missing } = app.about();
    app.modal(`<h2>PowerPoint</h2><div class="slides"><p class="mut">A presentation of this design for your customer. Open it in PowerPoint to show it or change it.</p>${
      list.length
        ? `<h3>Pictures</h3><div class="pics">${list
            .map(
              (p) =>
                `<label data-id="${esc(p.id)}"><img alt=""><span><input type="checkbox" data-pic ${p.on ? 'checked' : ''}>${esc(p.name)}</span>${p.old ? '<small class="mut">Older than the design</small>' : ''}</label>`,
            )
            .join('')}</div>`
        : '<p>Each view or render that you save in 3D gets its own large slide. This design has none yet, so only the first slide has a picture.</p>'
    }<h3>Slides</h3>${PARTS.map(
      ([k, name, text, on]) =>
        `<label class="part"><input type="checkbox" data-part="${k}" ${(k === 'total' ? on : (kept[k] ?? on)) ? 'checked' : ''}><span><b>${name}</b><br><span class="mut">${text}</span>${k === 'total' && missing ? `<br><span class="warn">${missing === 1 ? '1 item has' : `${missing} items have`} no price, so the total is not complete.</span>` : ''}</span></label>`,
    ).join('')}</div>
 <p id="slidesay" class="mut" role="status"></p><div class="row" style="justify-content:flex-end"><button data-act="close">Cancel</button><button class="pri" data-act="slides" data-v="save">Save PowerPoint</button></div>`);
    small(list).catch((e) => console.warn('pictures', e));
  }
  const place = (id) => $(`.slides [data-id="${CSS.escape(id)}"] img`);
  /* The small pictures arrive a little later */
  async function small(list) {
    const my = ++turn,
      renders = list.filter((p) => p.render),
      views = list.filter((p) => !p.render),
      put = (id, src) => {
        const i = my === turn && place(id);
        if (i && src) i.src = src;
      };
    (await app.load(renders.map((p) => p.id))).forEach((p, n) => put(renders[n].id, p?.thumb));
    if (!views.length) return;
    await app.ready();
    const a = (await app.view()?.pictures(() => views.map(camera), 256, 144)) ?? [];
    for (const { id, src } of a) put(id, src);
  }
  const camera = ({ id, name, camera: c }) => ({ ...c, id, name });

  /* The ticked pictures in their order, and the one for the first slide */
  async function photos(list) {
    const renders = list.filter((p) => p.render),
      views = list.filter((p) => !p.render),
      found = new Map();
    let lost = 0;
    (await app.load(renders.map((p) => p.id)).catch(() => [])).forEach((p, n) => {
      if (p) found.set(renders[n].id, p.src);
    });
    lost += renders.length - found.size;
    const good = renders.find((p) => found.has(p.id) && !p.old),
      /* without a saved picture, the first slide gets the angle that a photo would have */
      any = good || views.length || found.size;
    if (views.length || !any) {
      try {
        await Promise.race([app.ready(), new Promise((ok) => setTimeout(ok, 20000))]);
        const v = app.view();
        if (!v) throw new Error('The 3D engine is not loaded.');
        const w = 2000,
          h = Math.round((w * SCREEN[1]) / SCREEN[0]),
          cams = () => (any ? views.map(camera) : [{ ...v.best(w / h), id: '', name: '' }]);
        for (const { id, src } of await v.pictures(cams, w, h, { wait: 10000 })) found.set(id, src);
      } catch (e) {
        console.warn('3D pictures', e);
        lost += views.length || 1;
      }
    }
    const ready = new Map();
    for (const [id, src] of found) ready.set(id, await measured(src));
    return {
      pictures: list.flatMap((p) =>
        ready.has(p.id) ? [{ name: p.name, ...ready.get(p.id) }] : [],
      ),
      cover:
        ready.get(good?.id) ??
        ready.get(views.find((p) => ready.has(p.id))?.id) ??
        ready.values().next().value ??
        null,
      lost,
    };
  }

  async function save() {
    const button = $('#modal [data-act="slides"]');
    if (!button) return;
    const my = ++turn,
      /* the window was closed, or opened again */
      gone = () => my !== turn || !button.isConnected,
      picks = Object.fromEntries(
        PARTS.map(([k]) => [k, $(`.slides [data-part="${k}"]`).checked === true]),
      ),
      on = new Set(
        [...document.querySelectorAll('.slides [data-pic]:checked')].map(
          (e) => e.closest('[data-id]').dataset.id,
        ),
      ),
      { total, ...keep } = picks;
    app.set('slides', keep);
    /* what is in the design now; only what is ticked is looked up at all */
    const { file, logo, ...about } = app.about(),
      list = app.pictures().filter((p) => on.has(p.id)),
      { plan, walls } = picks.plan || picks.walls ? app.drawings() : {},
      finishes = picks.finishes ? app.finishes() : [],
      cabinets = picks.cabinets ? app.cabinets() : [],
      totals = total ? app.totals() : null;
    for (const e of document.querySelectorAll('.slides input')) e.disabled = true;
    button.disabled = true;
    $('#slidesay').textContent = 'Making the slides\u2026';
    try {
      const { pictures, cover, lost } = await photos(list),
        css = styles(),
        each = async (a, make) => {
          const out = [];
          for (const q of a) {
            if (gone()) break;
            out.push(await make(q));
          }
          return out;
        },
        facts = {
          ...about,
          day: new Date().toLocaleDateString('en-US', { dateStyle: 'long' }),
          logo: logo ? await measured(logo) : null,
          cover,
          pictures,
          plan: (await each(picks.plan ? [plan] : [], (q) => drawn(q, css)))[0],
          walls: await each(picks.walls ? walls : [], (q) => drawn(q, css)),
          finishes: await each(finishes, swatch),
          cabinets,
          totals,
        };
      if (gone()) return;
      const slides = deckOf(facts, picks);
      app.download(
        `${file}.pptx`,
        pptx({
          title: about.name,
          author: about.company,
          footer: [about.company, about.name].filter((s) => s).join('  \u00b7  '),
          date: new Date(),
          slides,
        }),
        TYPE,
      );
      app.close();
      app.toast(
        `The presentation is saved, with ${slides.length} slides.${lost ? ' Some pictures could not be made, so they are not in it.' : ''}`,
        lost ? 8000 : undefined,
      );
    } catch (e) {
      console.warn('slides', e);
      if (gone()) return;
      show();
      $('#slidesay').textContent = 'The presentation could not be made. Please try again.';
    }
  }
  return (what) => (what === 'save' ? save() : show());
}
