/* The window "3D link for the customer". core.js passes in what it needs from the app:
   { modal(html), toast, esc, get(key), set(key, value), project(): id of the open project,
     kitchen(): what the customer gets (share.js) }
   The setup and the links stay in this app and are not part of a project, so that a copied project
   never changes the link of another customer. */
import { linkOf, readSetup, sendKitchen, turnOff } from './client.js';

export function linkWindow(app) {
  const { esc } = app;
  let busy = '',
    problem = '';
  const setup = () => readSetup(app.get('linksetup')),
    links = () => app.get('links') ?? {},
    mine = () => links()[app.project()],
    keep = (project, link) => {
      const all = links();
      if (link) all[project] = link;
      else delete all[project];
      app.set('links', all);
    },
    btn = (act, text, cls = '') =>
      `<button data-act="link3d" data-v="${act}" class="${cls}" ${busy ? 'disabled' : ''}>${text}</button>`;

  function show() {
    const s = setup(),
      link = s && mine(),
      note = busy
        ? `<p role="status">${esc(busy)}</p>`
        : problem
          ? `<p class="warn" role="alert">${esc(problem)}</p>`
          : '',
      body = !s
        ? `<p>Your customer opens the kitchen on a phone or computer, walks around in it and opens the cabinets.</p>
    <p>This needs a one-time setup. Paste your setup code here:</p>
    <div class="row"><input id="linkcode" type="password" autocomplete="off" spellcheck="false" aria-label="Setup code" style="flex:1">${btn('setup', 'Save', 'pri')}</div>`
        : link
          ? `<p>Send this link to your customer:</p>
    <div class="row"><input id="linkurl" readonly aria-label="Link for the customer" value="${esc(linkOf(s, link.id))}" style="flex:1">${btn('copy', 'Copy link', 'pri')}</div>
    <p class="mut">Last updated ${esc(new Date(link.at).toLocaleString('en-US'))}. Changes you make in the design are not in the link until you update it. An update can take a minute to arrive.</p>
    <div class="row">${btn('send', 'Update the link')}${btn('off', 'Turn off the link', 'dan')}</div>`
          : `<p>Your customer can walk around in this kitchen and open the cabinets, on a phone or computer. They cannot change anything.</p>
    <p class="mut">The link has no prices, names, addresses, notes or cabinet codes in it. Anybody who has the link can open it, until you turn it off.</p>
    <div class="row">${btn('send', 'Make the link', 'pri')}</div>`;
    app.modal(
      `<h2>3D link for the customer</h2><div class="link3d">${body}${note}</div><div class="row" style="justify-content:flex-end;margin-top:14px">${s ? btn('reset', 'Change setup code') : ''}<button data-act="close">Close</button></div>`,
    );
  }
  async function work(text, run) {
    const project = app.project();
    busy = text;
    problem = '';
    show();
    try {
      await run(project);
    } catch (e) {
      problem = e.message;
      if (e.status === 404) keep(project, null);
    }
    busy = '';
    /* the answer may come after the window was closed */
    if (document.querySelector('.link3d')) show();
    else if (problem) app.toast(problem);
  }
  const acts = {
    setup() {
      const code = document.querySelector('#linkcode').value;
      problem = readSetup(code)
        ? ''
        : 'This is not a setup code. Copy all of it and paste it again.';
      if (!problem) app.set('linksetup', code.trim());
      show();
    },
    reset() {
      app.set('linksetup', '');
      problem = '';
      show();
    },
    send() {
      const old = mine()?.id,
        kitchen = app.kitchen();
      return work(old ? 'Updating the link\u2026' : 'Making the link\u2026', async (project) => {
        const id = await sendKitchen(setup(), kitchen, old);
        keep(project, { id, at: Date.now() });
      });
    },
    async copy() {
      const box = document.querySelector('#linkurl');
      box.select();
      try {
        await navigator.clipboard.writeText(box.value);
        app.toast('The link is copied. Paste it into a text or an email.');
      } catch {
        app.toast('Press Ctrl+C to copy the link.');
      }
    },
    off() {
      if (!confirm('Turn off this link? Your customer cannot open the kitchen with it any more.'))
        return;
      const { id } = mine();
      return work('Turning off the link\u2026', async (project) => {
        await turnOff(setup(), id);
        keep(project, null);
      });
    },
  };
  return (what) => {
    if (busy) return show();
    if (what) return acts[what]();
    problem = '';
    show();
  };
}
