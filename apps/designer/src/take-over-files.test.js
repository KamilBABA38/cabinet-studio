import { beforeEach, describe, expect, it } from 'vitest';
import { takeOverFiles } from './take-over-files.js';

/* All prices and projects here are invented. */
class MemoryStorage {
  #data = new Map();
  getItem = (key) => this.#data.get(key) ?? null;
  setItem = (key, value) => void this.#data.set(key, value);
}

const items = (b24) => [
  { code: 'B24', price: b24, asm: 25 },
  { code: 'W3030', price: null, prices: { SW: 11, SD: 12 } },
  { code: 'TUK', price: null },
];
const catalogs = (...list) =>
  JSON.stringify([{ id: 'linecraft', items: list.map(([code, price]) => ({ code, price })) }]);
const saved = (projects, more = {}) =>
  JSON.stringify({ 'kd.projects': JSON.stringify(projects), ...more });

describe('takeOverFiles', () => {
  let storage;
  const get = (key) => JSON.parse(storage.getItem(key));
  const priceOf = (code) => get('kd.catalogs')[0].items.find((item) => item.code === code);
  const run = (files, list = items(100)) =>
    takeOverFiles(storage, { pricesText: '', projectsText: '', ...files }, list);

  beforeEach(() => {
    storage = new MemoryStorage();
  });

  it('changes nothing without files', () => {
    expect(run({})).toEqual([]);
    expect(storage.getItem('kd.desktopFiles')).toBeNull();
  });

  it('copies everything into an app that was never opened', () => {
    run({ projectsText: saved({ a: { name: 'A' } }, { 'kd.last': '"a"', other: 'x' }) });
    expect(get('kd.projects')).toEqual({ a: { name: 'A' } });
    expect(get('kd.last')).toBe('a');
    expect(storage.getItem('other')).toBeNull();
  });

  it('adds missing projects to an app in use and never replaces one', () => {
    storage.setItem('kd.projects', JSON.stringify({ a: { name: 'Newer A' } }));
    run({ projectsText: saved({ a: { name: 'Old A' }, b: { name: 'B' } }) });
    expect(get('kd.projects')).toEqual({ a: { name: 'Newer A' }, b: { name: 'B' } });
  });

  it('does not bring back a deleted project from the same file', () => {
    const projectsText = saved({ a: {}, b: {} });
    run({ projectsText });
    storage.setItem('kd.projects', JSON.stringify({ a: {} }));
    run({ projectsText });
    expect(get('kd.projects')).toEqual({ a: {} });
  });

  it('puts prices into a catalog that was saved without them', () => {
    storage.setItem('kd.catalogs', catalogs(['B24', null], ['W3030', null], ['TUK', 7]));
    run({ pricesText: 'v1' });
    expect(priceOf('B24')).toEqual({ code: 'B24', price: 100, asm: 25 });
    expect(priceOf('W3030').prices).toEqual({ SW: 11, SD: 12 });
    expect(priceOf('TUK').price).toBe(7);
  });

  it('keeps later edits until the price file changes', () => {
    storage.setItem('kd.catalogs', catalogs(['B24', null]));
    run({ pricesText: 'v1' });
    storage.setItem('kd.catalogs', catalogs(['B24', 140]));
    run({ pricesText: 'v1' });
    expect(priceOf('B24').price).toBe(140);
    run({ pricesText: 'v2' }, items(120));
    expect(priceOf('B24').price).toBe(120);
  });

  it('keeps the prices that came with the projects on the first start', () => {
    const projectsText = saved({}, { 'kd.catalogs': catalogs(['B24', 140]) });
    run({ pricesText: 'v1', projectsText });
    expect(priceOf('B24').price).toBe(140);
  });

  it.each(['not json', '[]', '{}', '{"kd.projects":"[]"}'])(
    'reports an unreadable projects file: %s',
    (projectsText) => {
      storage.setItem('kd.projects', '{"a":{}}');
      expect(run({ projectsText })).toHaveLength(1);
      expect(get('kd.projects')).toEqual({ a: {} });
    },
  );

  it('reports a price file without prices', () => {
    expect(run({ pricesText: 'hello' }, [{ code: 'B24', price: null }])).toHaveLength(1);
  });
});
