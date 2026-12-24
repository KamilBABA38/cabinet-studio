import { describe, expect, it } from 'vitest';
import { LinkError, linkOf, readSetup, sendKitchen, turnOff } from './client.js';
import { readShared, shareable } from './share.js';
import worker, { MOST } from './worker.js';

const PIC = 'data:image/jpeg;base64,AAAA';
const mat = (id, kind) => ({
  id,
  kind,
  name: 'SECRET photo',
  src: PIC,
  thumb: PIC,
  w: 24,
  ratio: 1,
});
/* every text that must stay at home says SECRET */
const project = () => ({
  id: 'SECRETid',
  v: 5,
  name: 'SECRET kitchen',
  customer: 'SECRET Smith',
  address: 'SECRET street',
  updated: 1,
  room: { w: 150, d: 120, h: 96, top: 84, note: 'SECRET' },
  walls: [{ id: 'a', ax: 0, ay: 0, bx: 150, by: 0, t: 4.5, name: 'SECRET' }],
  notes: [{ text: 'SECRET' }],
  extras: [{ code: 'SECRET', q: 1 }],
  costs: [{ name: 'SECRET', price: 1 }],
  price: { markup: 'SECRET' },
  views: [{ name: 'SECRET' }],
  renders: ['SECRET'],
  catalogId: 'SECRET',
  style: { color: 'SW', counter: 'u:mine', floor: 'oak' },
  opts: { counter: true, ctT: 1.5, asm: 'SECRET' },
  items: [
    {
      id: 'x',
      src: 'cab',
      code: 'SECRET24',
      name: 'SECRET',
      tr: 'SECRET',
      note: 'SECRET',
      price: 'SECRET',
      type: 'base',
      x: 20,
      y: 12,
      z: 0,
      w: 24,
      h: 34.5,
      d: 24,
      rot: 0,
      acc: [{ code: 'SECRET', q: 1 }],
    },
    {
      id: 'm',
      src: 'mold',
      type: 'molding',
      code: 'CM8',
      x: 0,
      y: 0,
      z: 84,
      w: 96,
      h: 3,
      d: 3,
      rot: 0,
    },
  ],
});
const boxes = (i) =>
  i.acc ? [{ code: 'SECRET-2', kind: 'bin', w: 18, h: 9, d: 20, y: 5, price: 'SECRET' }] : [];
const share = () => shareable(project(), [mat('mine', 'counter'), mat('other', 'floor')], boxes);

describe('what a customer gets', () => {
  it('has the shapes and colours and nothing that belongs to the business', () => {
    const s = share();
    expect(JSON.stringify(s)).not.toContain('SECRET');
    expect(s.items[0]).toMatchObject({ type: 'base', x: 20, w: 24, code: '' });
    expect(s.items[0].boxes).toEqual([{ kind: 'bin', w: 18, h: 9, d: 20, y: 5, code: '-2' }]);
    expect(s.items[1].code).toBe('CM8');
    expect(s.walls).toEqual([{ id: 'a', ax: 0, ay: 0, bx: 150, by: 0, t: 4.5 }]);
  });
  it('knows from which fronts the toe kick was taken off', () => {
    const p = project();
    p.items[0].bare = ['toe:0'];
    expect(shareable(p, [], boxes).items[0].bare).toEqual(['toe:0']);
  });
  it('takes only the photos along that this kitchen shows', () => {
    expect(share().mats.map((m) => m.id)).toEqual(['mine']);
  });
  it('does not change the project', () => {
    const p = project();
    shareable(p, [], boxes);
    expect(p).toEqual(project());
  });
  it('reads what it wrote, and refuses anything else', () => {
    const s = JSON.parse(JSON.stringify(share()));
    expect(readShared(s)).toMatchObject({ room: { w: 150 }, items: [{ id: 'x' }, { id: 'm' }] });
    for (const bad of [
      null,
      [],
      'x',
      {},
      { ...s, v: 2 },
      { ...s, items: [{}] },
      { ...s, items: 'x' },
      { ...s, walls: [null] },
      { ...s, room: { w: '150', d: 1, h: 1 } },
    ])
      expect(readShared(bad)).toBeNull();
  });
  it('takes no picture from another address', () => {
    const s = share();
    s.mats[0].src = 'https://example.com/a.jpg';
    expect(readShared(s).mats).toEqual([]);
  });
});

describe('the setup code', () => {
  const key = 'k'.repeat(32);
  it('is an address with a key', () => {
    expect(readSetup(` https://a.b.workers.dev/#${key}\n`)).toEqual({
      url: 'https://a.b.workers.dev',
      key,
    });
    expect(linkOf(readSetup(`https://a.dev#${key}`), 'ID')).toBe('https://a.dev/k/ID');
  });
  it('never sends the key over an open connection', () => {
    for (const t of [null, '', 'hello', `http://a.dev#${key}`, 'https://a.dev', 'https://a.dev#ab'])
      expect(readSetup(t)).toBeNull();
    expect(readSetup(`http://localhost:4176#${key}`)).toMatchObject({ key });
  });
});

describe('the link service', () => {
  const KEY = 'k'.repeat(32),
    setup = { url: 'https://links.test', key: KEY };
  const service = () => {
    const kept = new Map(),
      env = {
        KEY,
        KITCHENS: {
          get: async (k) => kept.get(k) ?? null,
          put: async (k, v) => void kept.set(k, v),
          delete: async (k) => void kept.delete(k),
        },
      };
    return { kept, get: (url, o) => worker.fetch(new Request(url, o), env), env };
  };
  const open = (s, id) => s.get(`${setup.url}/api/links/${id}`);

  it('makes, updates and turns off a link', async () => {
    const s = service(),
      id = await sendKitchen(setup, share(), undefined, s.get);
    expect(id).toMatch(/^[\w-]{22}$/);
    const answer = await open(s, id);
    expect(answer.headers.get('x-robots-tag')).toContain('noindex');
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(readShared(await answer.json()).room.w).toBe(150);

    const next = share();
    next.room.w = 200;
    expect(await sendKitchen(setup, next, id, s.get)).toBe(id);
    expect((await (await open(s, id)).json()).room.w).toBe(200);

    await turnOff(setup, id, s.get);
    expect((await open(s, id)).status).toBe(404);
    /* a link that was turned off stays off */
    await expect(sendKitchen(setup, next, id, s.get)).rejects.toMatchObject({ status: 404 });
    expect(s.kept.size).toBe(0);
  });
  it('gives every kitchen a link of its own', async () => {
    const s = service(),
      ids = await Promise.all(
        Array.from({ length: 50 }, () => sendKitchen(setup, share(), undefined, s.get)),
      );
    expect(new Set(ids).size).toBe(50);
  });
  it('knows how a molding goes around its ends', () => {
    const P = project();
    Object.assign(P.items[1], { rl: 12, rr: 0, tl: 0, tr: -90 });
    expect(shareable(P, []).items[1]).toMatchObject({ rl: 12, rr: 0, tl: 0, tr: -90 });
    /* a molding that was not placed on cabinets has a name there */
    P.items[1].tr = 'SECRET';
    expect(JSON.stringify(shareable(P, []))).not.toContain('SECRET');
  });
  it('takes the style and the finishes of a wood hood along, but not its name or price', () => {
    const P = project(),
      hood = { type: 'hood', src: 'app', x: 50, y: 11, z: 66, w: 36, h: 30, d: 22, rot: 0 },
      look = { hood: 'strap', color: 'walnut', band: 'honey' };
    P.items.push({ id: 'h', ...hood, ...look, code: 'SECRET', name: 'SECRET', price: 'SECRET' });
    const text = JSON.stringify(shareable(P, []));
    expect(text).not.toContain('SECRET');
    expect(readShared(JSON.parse(text)).items.at(-1)).toMatchObject({ ...hood, ...look });
  });
  it('lets nobody without the key write, delete or list', async () => {
    const s = service(),
      id = await sendKitchen(setup, share(), undefined, s.get),
      bad = { ...setup, key: 'x'.repeat(32) };
    await expect(sendKitchen(bad, share(), undefined, s.get)).rejects.toMatchObject({
      status: 401,
    });
    await expect(sendKitchen(bad, share(), id, s.get)).rejects.toMatchObject({ status: 401 });
    await expect(turnOff(bad, id, s.get)).rejects.toMatchObject({ status: 401 });
    expect((await s.get(`${setup.url}/api/links`)).status).toBe(401);
    expect((await s.get(`${setup.url}/api/links`, { method: 'POST', body: '{}' })).status).toBe(
      401,
    );
    expect(s.kept.size).toBe(1);
    /* a service without a key lets nobody in */
    delete s.env.KEY;
    const none = { ...setup, key: 'undefined' };
    await expect(sendKitchen(none, share(), undefined, s.get)).rejects.toMatchObject({
      status: 401,
    });
  });
  it('takes only kitchens of a sensible size', async () => {
    const s = service(),
      send = (body) =>
        s.get(`${setup.url}/api/links`, {
          method: 'POST',
          headers: { authorization: 'Bearer ' + KEY },
          body,
        });
    expect((await send('hello')).status).toBe(400);
    expect((await send('{}')).status).toBe(400);
    expect((await send('x'.repeat(MOST + 1))).status).toBe(413);
    expect(s.kept.size).toBe(0);
  });
  it('says in plain words what went wrong', async () => {
    const offline = () => Promise.reject(new TypeError('Failed to fetch'));
    await expect(sendKitchen(setup, share(), undefined, offline)).rejects.toThrow('No connection');
    expect(new LinkError(401).message).toContain('setup code');
    expect(new LinkError(500).message).toContain('did not accept');
  });
});
