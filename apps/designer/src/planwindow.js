/* The window "New from a plan": choose the pages, let the AI read them, check what was read, and
   make a new project from it. core.js passes in what this needs from the app:

   { show(html, cls), hide(), esc, fmt, parseLen, usd, toast, getKey(), setKey(key), kit(),
     preview(built): { svg, box, clashes: Set of refs }, create(built, reading, notes) }

   Nothing here changes the open project. The state outlives the window, so that closing it by
   mistake never costs a reading that was paid for. */
import { askClaude, estimate, ReadError } from './planai.js';
import { buildPlan, markKey } from './planbuild.js';
import { MOST_PAGES, PageError, drawPage, openFiles, toSend } from './planpages.js';
import { KINDS, OPENINGS, PlanError, checkReading } from './planread.js';

const FRONTS = { down: 'Down', up: 'Up', left: 'Left', right: 'Right' };
const STEPS = {
  send: 'Sending the pages…',
  think: 'Reading the plan and the handwriting…',
  write: 'Writing down the sizes…',
};
const MOST_NOTES = 12;

export function planWindow(app) {
  const { esc, fmt } = app;
  let step = 'files',
    pages = [],
    busy = '',
    problem = null,
    reading = null, // what was read, with the corrections of the user
    seen = [], // the pages that belong to the reading
    cost = 0,
    built = null,
    view = null,
    tab = 'plan',
    at = 0,
    zoom = 1,
    sure = false,
    run = null; // the request that is on its way

  const root = () => document.querySelector('.box.plan');
  const btn = (act, text, more = '') => `<button data-pl="${act}" ${more}>${text}</button>`;

  /* ----- Choosing the pages ----- */
  function filesHTML() {
    const key = app.getKey(),
      n = pages.length,
      [low, high] = estimate(pages.flatMap((p) => p.images)),
      shots = pages
        .map(
          (p, k) =>
            `<figure><img src="${p.url}" alt="Page ${k + 1}"><figcaption>Page ${k + 1}</figcaption>
            <div>${btn('turn', 'Turn', `data-k="${k}" aria-label="Turn page ${k + 1}"`)}${btn('take', 'Remove', `data-k="${k}" aria-label="Remove page ${k + 1}"`)}</div></figure>`,
        )
        .join('');
    return `<h2>New from a plan</h2>
    <div class="plbody"><div class="plstart">
      <p class="mut">Add every page that shows this room: PDF files, scans, or photos of a sketch. Handwriting is read too. Use only one room at a time.</p>
      <button class="drop" data-pl="pick"><b>${n ? 'Add more pages' : 'Choose files'}</b><span class="mut">or drop them here. PDF, JPG or PNG, up to ${MOST_PAGES} pages.</span></button>
      ${n ? `<div class="plshots">${shots}</div><p class="mut">Turn pages that are not upright. It helps the reading.</p>` : ''}
      ${
        key
          ? `<p>Your Claude key is saved on this computer. ${btn('forget', 'Forget key')}</p>`
          : `<div class="plkey"><b>One time only: your Claude key</b>
        <p class="mut">The plan is read by Claude, an AI service of the company Anthropic. You need your own account there. Make one at <b>platform.claude.com</b>, add some credit, open <b>API keys</b>, make a key and paste it here.</p>
        <label>Key <input id="plkey" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…"></label>
        <p class="mut">The key is saved on this computer only, not in your projects. Anyone who can use this computer could find it, so set a monthly limit in your account.</p></div>`
      }
      ${
        n
          ? `<div class="plsend"><b>Before you send</b>
        <p>${n === 1 ? 'This page goes' : `These ${n} pages go`} to Anthropic with everything on ${n === 1 ? 'it' : 'them'}, also names and addresses, and with the cabinet codes of your catalog. No prices are sent. Anthropic keeps the pages for up to 30 days and does not train its AI with them.</p>
        <p>Cost: about ${app.usd(low)} to ${app.usd(high)}, paid from your Anthropic account. This is an estimate.</p></div>`
          : ''
      }
    </div></div>
    <div class="plfoot"><span class="mut">Your open project is not changed.</span><span class="grow"></span>
      ${reading ? btn('back', 'Open the last list') : ''}
      <button data-act="close">Close</button>
      ${btn('read', 'Send and read the plan', `class="pri" ${n && !busy ? '' : 'disabled'}`)}</div>`;
  }
  const waitHTML = () => `<h2>New from a plan</h2>
    <div class="plwait" role="status"><progress></progress><b id="plstep">${STEPS.send}</b>
      <p class="mut">This can take a few minutes. You can close this window and go on working.</p></div>
    <div class="plfoot"><span class="grow"></span><button data-act="close">Close</button>${btn('stop', 'Stop')}</div>`;

  /* ----- Checking what was read ----- */
  const left = (m) => m.level === 'ask' || (m.level === 'check' && !m.ok);
  function rebuild() {
    built = buildPlan(reading, app.kit());
    view = built.room ? app.preview(built) : null;
    for (const ref of view?.clashes ?? []) {
      const m = {
        at: ref,
        level: 'check',
        text: 'It does not fit here: it runs into something, or out of the room.',
      };
      m.ok = !!reading.ok?.[markKey(m)];
      built.marks.push(m);
    }
  }
  const marksHTML = (ref) =>
    built.marks
      .map((m, k) =>
        m.at === ref
          ? `<div class="plmark ${m.level} ${m.ok ? 'ok' : ''}" ${left(m) ? 'data-open' : ''}>
            <span>${esc(m.text)}</span>${m.fix ? btn('fix', esc(m.fix.label), `data-k="${k}"`) : ''}${
              m.level === 'check'
                ? btn('ok', m.ok ? 'Checked' : 'OK', `data-k="${k}" aria-pressed="${!!m.ok}"`)
                : ''
            }</div>`
          : '',
      )
      .join('');
  const field = (path, v, name, more = '') =>
      `<label><span>${name}</span><input data-path="${path}" value="${esc(v ?? '')}" autocomplete="off" ${more}></label>`,
    size = (path, s, name, hint) =>
      field(
        path,
        s.value == null ? '' : fmt(s.value),
        name,
        `class="num" data-size placeholder="${hint == null ? '?' : esc(fmt(hint))}"`,
      ),
    choice = (path, v, name, all) =>
      `<label><span>${name}</span><select data-path="${path}">${
        v in all ? '' : `<option value="${esc(v)}" selected>?</option>`
      }${Object.entries(all)
        .map(
          ([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`,
        )
        .join('')}</select></label>`,
    page = (n) =>
      seen.length > 1
        ? btn('page', `p. ${n}`, `class="plpage" data-k="${n - 1}" title="Show page ${n}"`)
        : '';
  const use = (path, v, name) =>
    `<label class="pluse"><input type="checkbox" data-path="${path}" ${v ? 'checked' : ''}> ${esc(name)}</label>`;
  const row = (ref, off, html) =>
    `<div class="plrow ${off ? 'off' : ''}" data-ref="${ref}"><div class="plfields">${html}</div>${marksHTML(ref)}</div>`;

  function itemHTML(i, k, spots) {
    const p = built.placed[`item:${k}`],
      path = `items.${k}`;
    return row(
      `item:${k}`,
      !i.use,
      use(`${path}.use`, i.use, i.label || i.code || KINDS[i.kind]) +
        choice(`${path}.kind`, i.kind, 'What', KINDS) +
        field(
          `${path}.code`,
          i.code,
          'Code',
          `list="plcodes" placeholder="${esc(p?.code ?? '')}"`,
        ) +
        size(`${path}.width`, i.width, 'Width', p?.w) +
        size(`${path}.height`, i.height, 'Height', p?.h) +
        size(`${path}.from`, i.from, 'From left', p?.s0) +
        choice(`${path}.wall`, i.wall, 'Where', spots) +
        page(i.page),
    );
  }
  function reviewHTML() {
    const r = reading,
      walls = Object.fromEntries(
        r.walls.map((w, k) => [
          w.id,
          `${w.id}${built.walls[k] ? ` (${built.walls[k].side})` : ''}`,
        ]),
      ),
      spots = { ...walls, ...Object.fromEntries(r.islands.map((q) => [q.id, `Island ${q.id}`])) },
      fixes = built.marks.filter((m) => m.fix && m.at.startsWith('wall:')),
      section = (name, html, more = '') =>
        html ? `<section><h3>${name}</h3>${more}${html}</section>` : '',
      of = (id) =>
        r.items
          .map((i, k) => ((i.wall in spots ? i.wall : '') === id ? itemHTML(i, k, spots) : ''))
          .join('');
    return `<h2>Check what was read</h2>
    <div class="plcols">
      <div class="plleft">
        <div class="pltabs" role="tablist">${btn('tab', 'Your plan', `role="tab" data-v="plan" aria-selected="${tab === 'plan'}"`)}${btn('tab', 'New layout', `role="tab" data-v="new" aria-selected="${tab === 'new'}"`)}
          <span class="grow"></span>${tab === 'plan' && seen.length > 1 ? seen.map((_, k) => btn('page', k + 1, `data-k="${k}" aria-label="Page ${k + 1}" aria-pressed="${k === at}"`)).join('') : ''}
          ${tab === 'plan' ? btn('zoom', '−', 'data-v="-1" aria-label="Smaller"') + btn('zoom', '+', 'data-v="1" aria-label="Larger"') : ''}</div>
        <div class="plview">${
          tab === 'plan'
            ? `<img src="${seen[at]?.url ?? ''}" alt="Page ${at + 1} of your plan" style="width:${zoom * 100}%">`
            : view
              ? `<svg class="dw" viewBox="${view.box.x} ${view.box.y} ${view.box.w} ${view.box.h}" role="img" aria-label="The new layout">${view.svg}${built.walls
                  .map(
                    (w, k) =>
                      `<g class="plwall"><circle cx="${w.x}" cy="${w.y}" r="6"/><text x="${w.x}" y="${w.y}" dy=".35em">${esc(r.walls[k].id)}</text></g>`,
                  )
                  .join('')}</svg>`
              : '<p class="mut">The layout shows here when the walls are complete.</p>'
        }</div></div>
      <div class="pllist" tabindex="-1">
        <datalist id="plcodes">${app
          .kit()
          .items.map((c) => `<option value="${esc(c.code)}">${esc(c.name)}</option>`)
          .join('')}</datalist>
        ${section(
          'The AI was not sure about',
          r.doubts
            .map(
              (d, k) =>
                `<div class="plrow" data-ref="doubt:${k}">${marksHTML(`doubt:${k}`)}${page(d.page)}</div>`,
            )
            .join(''),
        )}
        ${section(
          'Project',
          `<div class="plrow"><div class="plfields">${field('name', r.name, 'Name', 'placeholder="New project"')}${field('customer', r.customer, 'Customer')}${field('address', r.address, 'Address')}</div></div>`,
        )}
        ${section(
          'Room',
          row('ceiling', false, size('ceiling', r.ceiling, 'Ceiling height', built.room?.h)) +
            marksHTML('room') +
            r.walls
              .map((w, k) =>
                row(
                  `wall:${k}`,
                  false,
                  `<b class="plname">Wall ${esc(walls[w.id])}</b>` +
                    size(`walls.${k}.length`, w.length, 'Length', built.lengths[k]) +
                    (r.closed || k < r.walls.length - 1
                      ? field(
                          `walls.${k}.corner`,
                          w.corner,
                          'Corner at its right end',
                          'class="num" data-angle',
                        )
                      : '') +
                    page(w.page),
                ),
              )
              .join(''),
          `<p class="mut">Sizes in inches or feet: 150 or 12' 6". Left and right are as you see them when you stand in the room and look at the wall.${r.closed ? '' : ' Only a part of the room is drawn, so the other sides stay open.'}</p>${fixes.length > 1 ? btn('fixwalls', 'Use all sizes from the drawing') : ''}`,
        )}
        ${section(
          'Windows and doors',
          r.openings
            .map((o, k) =>
              row(
                `open:${k}`,
                !o.use,
                use(`openings.${k}.use`, o.use, OPENINGS[o.kind]) +
                  choice(`openings.${k}.kind`, o.kind, 'What', OPENINGS) +
                  size(`openings.${k}.width`, o.width, 'Width') +
                  size(`openings.${k}.height`, o.height, 'Height') +
                  (o.kind === 'window' ? size(`openings.${k}.sill`, o.sill, 'From floor') : '') +
                  size(`openings.${k}.from`, o.from, 'From left', built.placed[`open:${k}`]?.s0) +
                  choice(`openings.${k}.wall`, o.wall, 'Where', walls) +
                  page(o.page),
              ),
            )
            .join(''),
        )}
        ${section('Without a place', of(''))}
        ${r.walls.map((w) => section('Wall ' + esc(walls[w.id]), of(w.id))).join('')}
        ${r.islands
          .map((q, k) =>
            section(
              `Island ${esc(q.id)}`,
              row(
                `island:${k}`,
                false,
                choice(`islands.${k}.front`, q.front, 'Doors face', FRONTS) +
                  size(`islands.${k}.left`, q.left, 'From the left') +
                  size(`islands.${k}.back`, q.back, 'From the back') +
                  page(q.page),
              ) + of(q.id),
            ),
          )
          .join('')}
        ${section(
          'Notes',
          r.notes
            .map(
              (n, k) =>
                `<div class="plrow ${n.use ? '' : 'off'}">${use(`notes.${k}.use`, n.use, n.text)}</div>`,
            )
            .join(''),
          '<p class="mut">These are put under the new plan.</p>',
        )}
      </div>
    </div>
    <div class="plfoot">${footHTML()}</div>`;
  }
  function footHTML() {
    const asks = built.marks.filter((m) => m.level === 'ask').length,
      checks = built.marks.filter(left).length - asks,
      many = (n, one, more) => `${n} ${n === 1 ? one : more}`,
      text = sure
        ? `${many(checks, 'reading is', 'readings are')} not checked yet. A wrong size means a wrong cabinet. They will be listed under the new plan.`
        : asks
          ? `${many(asks, 'thing', 'things')} to answer${checks ? `, ${checks} to check` : ''}`
          : checks
            ? `${many(checks, 'reading', 'readings')} to check`
            : 'Everything is checked';
    return `<b role="status">${text}</b>${asks + checks ? btn('next', 'Show next') : ''}<span class="grow"></span>
      ${cost ? `<span class="mut">This reading cost about ${app.usd(cost)}</span>` : ''}
      ${btn('files', 'Back')}<button data-act="close">Close</button>
      ${btn('make', sure ? 'Create anyway' : 'Create the layout', `class="pri" ${asks || !built.room ? 'disabled' : ''}`)}`;
  }

  /* ----- Showing it ----- */
  function render() {
    const old = root(),
      list = old?.querySelector('.pllist')?.scrollTop ?? 0,
      pic = old?.querySelector('.plview'),
      spot = [pic?.scrollLeft ?? 0, pic?.scrollTop ?? 0],
      typed = old?.querySelector('#plkey')?.value,
      f = document.activeElement,
      focus = old?.contains(f) && (f.dataset.path ? `[data-path="${f.dataset.path}"]` : null);
    const html = step === 'files' ? filesHTML() : step === 'wait' ? waitHTML() : reviewHTML(),
      note = busy
        ? `<div class="plnote" role="status">${esc(busy)}</div>`
        : problem
          ? `<div class="plnote bad" role="alert">${esc(problem)}</div>`
          : '';
    app.show(html.replace('</h2>', `</h2>${note}`), `plan ${step === 'check' ? 'full' : ''}`);
    const box = root(),
      now = box.querySelector('.pllist');
    if (now) now.scrollTop = list;
    const nowPic = box.querySelector('.plview');
    if (nowPic) [nowPic.scrollLeft, nowPic.scrollTop] = spot;
    if (typed && box.querySelector('#plkey')) box.querySelector('#plkey').value = typed;
    if (focus) box.querySelector(focus)?.focus();
  }
  const refresh = () => {
    if (root()) render();
  };

  async function add(files) {
    files = [...files];
    if (!files.length || busy || step !== 'files') return;
    problem = null;
    busy = 'Opening the pages…';
    render();
    try {
      pages.push(...(await openFiles(files, pages.length)));
    } catch (e) {
      problem = e instanceof PageError ? e.message : 'These files could not be opened.';
    }
    busy = '';
    refresh();
  }
  function pick() {
    const i = document.createElement('input');
    i.type = 'file';
    i.multiple = true;
    i.accept = 'application/pdf,.pdf,image/*';
    i.onchange = () => add(i.files);
    i.click();
  }

  async function read() {
    const field = root()?.querySelector('#plkey');
    if (field) {
      const key = field.value.trim();
      if (!/^sk-ant-[\w-]{20,}$/.test(key)) {
        problem = key
          ? 'This does not look like a key. It starts with sk-ant- and has no spaces.'
          : 'Paste your key first.';
        render();
        root().querySelector('#plkey').focus();
        return;
      }
      if (!app.setKey(key)) return;
    }
    const mine = (run = new AbortController());
    problem = null;
    step = 'wait';
    render();
    const sent = [...pages];
    try {
      const images = await toSend(sent),
        a = await askClaude({
          key: app.getKey(),
          images,
          codes: app.kit().items.map((c) => c.code),
          signal: mine.signal,
          step: (name) => {
            const t = run === mine && root()?.querySelector('#plstep');
            if (t && t.textContent !== STEPS[name]) t.textContent = STEPS[name];
          },
        });
      if (run !== mine) return;
      cost = a.cost;
      const r = checkReading(a.answer, sent.length);
      r.ok = {};
      reading = r;
      seen = sent;
      at = 0;
      zoom = 1;
      tab = 'plan';
      sure = false;
      rebuild();
      step = 'check';
    } catch (e) {
      if (run !== mine) return;
      step = 'files';
      if (e.stopped) problem = null;
      else if (e instanceof ReadError || e instanceof PageError) problem = e.message;
      else if (e instanceof PlanError)
        problem =
          e.message === 'No walls were found.'
            ? 'No room was found on these pages. Use a page that shows the walls from above, upright and sharp.'
            : 'The answer of the AI was not usable. Try again.';
      else problem = 'Something went wrong while reading the plan. Try again.';
      if (e.cost) problem += ` This try cost about ${app.usd(e.cost)}.`;
      if (e.key) app.setKey(null);
    }
    run = null;
    if (root()) render();
    else
      app.toast(
        step === 'check'
          ? 'The plan was read. Open "New from a plan" to check it.'
          : 'The plan could not be read. Open "New from a plan" to see why.',
      );
  }

  /* ----- Corrections ----- */
  const reach = (path) => {
    const keys = String(path).split('.'),
      last = keys.pop();
    return [keys.reduce((o, k) => o[k], reading), last];
  };
  const typedSize = (value) => ({ value, written: '', sure: value != null, user: value != null });
  function changed() {
    sure = false;
    rebuild();
    render();
  }
  function correct(el) {
    const [o, k] = reach(el.dataset.path),
      text = el.value.trim();
    if (el.type === 'checkbox') o[k] = el.checked;
    else if ('size' in el.dataset) {
      const v = text ? app.parseLen(text) : null;
      if (v != null && !(v >= 0 && v <= 1200)) {
        app.toast(`Type a size such as 150 or 12' 6"`);
        el.value = o[k].value == null ? '' : fmt(o[k].value);
        return;
      }
      if (v === o[k].value) return;
      o[k] = typedSize(v);
    } else if ('angle' in el.dataset) {
      const v = Number(text.replace('°', ''));
      if (!(v >= 20 && v <= 340)) {
        app.toast('Type an angle from 20 to 340. A normal corner is 90.');
        el.value = o[k];
        return;
      }
      Object.assign(o, { corner: v, cornerSure: true });
    } else {
      o[k] = text;
      /* what the user has chosen is known */
      if (el.dataset.path.startsWith('items.') && (k === 'kind' || k === 'code')) {
        o.sure = true;
        if (k === 'code') o.use = true;
        if (k === 'kind') Object.assign(o, { use: true, row: rowOf(text, o.row) });
        /* sizes of the old code say nothing about the new one */
        if (k === 'code') for (const s of ['width', 'height', 'depth']) o[s] = typedSize(null);
      }
      if (k === 'kind' && el.dataset.path.startsWith('openings.')) o.sure = true;
    }
    changed();
  }
  const UPPER = ['wall', 'wallglass', 'wallopen', 'winerack', 'wallcorner', 'wallblind', 'shelf'];
  const rowOf = (kind, old) =>
    UPPER.includes(kind) || kind === 'ctd'
      ? 'upper'
      : ['filler', 'panel', 'other'].includes(kind)
        ? old
        : 'floor';
  function fix(m) {
    const [o, k] = reach(m.fix.path.join('.'));
    o[k] = typedSize(m.fix.value);
  }

  function create() {
    const open = built.marks.filter((m) => m.level === 'check' && !m.ok);
    if (open.length && !sure) {
      sure = true;
      render();
      return;
    }
    const name = (m) => {
        const [what, k] = m.at.split(':');
        if (what === 'wall') return `Wall ${reading.walls[k].id}: `;
        if (what === 'item') return `${built.placed[m.at]?.code ?? KINDS[reading.items[k].kind]}: `;
        if (what === 'open') return `${OPENINGS[reading.openings[k].kind]}: `;
        if (what === 'island') return `Island ${reading.islands[k].id}: `;
        return '';
      },
      texts = open.slice(0, MOST_NOTES).map((m) => `Not checked: ${name(m)}${m.text}`);
    if (open.length > MOST_NOTES) texts.push(`Not checked: ${open.length - MOST_NOTES} more.`);
    const done = built;
    step = 'files';
    pages = [];
    sure = false;
    app.hide();
    app.create(done, reading, texts);
  }

  const ACTS = {
    pick,
    read,
    async turn(b) {
      const p = pages[b.dataset.k];
      if (busy) return;
      busy = 'Turning the page…';
      render();
      p.turn = (p.turn + 90) % 360;
      try {
        await drawPage(p);
      } catch {
        problem = 'This page could not be turned.';
      }
      busy = '';
      refresh();
    },
    take(b) {
      if (busy) return;
      pages.splice(b.dataset.k, 1);
      problem = null;
      render();
    },
    forget() {
      app.setKey(null);
      render();
    },
    stop() {
      run?.abort();
      run = null;
      step = 'files';
      render();
    },
    back() {
      step = 'check';
      problem = null;
      rebuild();
      render();
    },
    files() {
      step = 'files';
      render();
    },
    tab(b) {
      tab = b.dataset.v;
      render();
    },
    page(b) {
      tab = 'plan';
      at = +b.dataset.k;
      render();
    },
    zoom(b) {
      zoom = Math.max(1, Math.min(6, zoom * (b.dataset.v > 0 ? 1.5 : 1 / 1.5)));
      render();
    },
    ok(b) {
      const m = built.marks[b.dataset.k],
        key = markKey(m);
      if (m.ok) delete reading.ok[key];
      else reading.ok[key] = true;
      m.ok = !m.ok;
      sure = false;
      render();
    },
    fix(b) {
      fix(built.marks[b.dataset.k]);
      changed();
    },
    fixwalls() {
      built.marks.filter((m) => m.fix && m.at.startsWith('wall:')).forEach(fix);
      changed();
    },
    next() {
      const all = [...root().querySelectorAll('[data-open]')],
        first = all.find((m) => m.classList.contains('ask')) ?? all[0];
      root()
        .querySelectorAll('.plnow')
        .forEach((m) => m.classList.remove('plnow'));
      first?.classList.add('plnow');
      first?.scrollIntoView({ block: 'center' });
      first?.querySelector('button')?.focus({ preventScroll: true });
    },
    make: create,
  };

  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('.box.plan button[data-pl]');
    if (b && !b.disabled) ACTS[b.dataset.pl](b);
  });
  document.addEventListener('change', (e) => {
    if (e.target.matches?.('.box.plan [data-path]')) correct(e.target);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches?.('.box.plan input[data-path]')) e.target.blur();
  });
  /* While this window is open, files belong to it and not to the photo of a countertop */
  for (const [name, files] of [
    ['paste', (e) => e.clipboardData?.files],
    ['drop', (e) => e.dataTransfer?.files],
  ])
    document.addEventListener(
      name,
      (e) => {
        if (!root() || !files(e)?.length) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        add(files(e));
      },
      true,
    );
  return { open: render };
}
