import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isFull, isRenderPicture, lookOf, quoteLayout, readRenders } from './renders.js';

const project = () => ({
  items: [
    { id: 'a', code: 'B24', name: 'Base', x: 12, y: 12, w: 24, price: null, note: '' },
    { id: 'b', code: 'SB36', name: 'Sink base', x: 42, y: 12, w: 36, price: null, note: '' },
  ],
  room: { w: 144, d: 120, h: 96, top: 84 },
  walls: [],
  style: { color: 'SW', counter: 'u:stone' },
  opts: { counter: true, toe: true },
  price: { markup: 0 },
  notes: [],
  customer: '',
});
const stone = (o = {}) => ({ id: 'stone', name: 'Stone', w: 60, ratio: 1, thumb: 'x', ...o });

describe('the design a render was made from', () => {
  const look = lookOf(project(), [stone()]);
  const after = (change) => {
    const p = project();
    change(p);
    return lookOf(p, [stone()]);
  };

  it('is another one after a change that can be seen', () => {
    for (const change of [
      (p) => (p.items[0].x += 1),
      (p) => p.items.pop(),
      (p) => (p.items[1].color = 'SG'),
      (p) => (p.room.h = 108),
      (p) => p.walls.push({ id: 'w' }),
      (p) => (p.style.color = 'SG'),
      (p) => (p.opts.crown = true),
    ])
      expect(after(change)).not.toBe(look);
    expect(lookOf(project(), [stone({ thumb: 'y' })])).not.toBe(look);
    expect(lookOf(project(), [])).not.toBe(look);
  });

  it('stays the same after a change that nobody can see', () => {
    for (const change of [
      (p) => (p.items[0].price = 120),
      (p) => (p.items[0].note = 'call the plumber'),
      (p) => (p.price.markup = 20),
      (p) => p.notes.push({ id: 'n' }),
      (p) => (p.customer = 'Smith'),
      (p) => (p.opts.walk = 42),
      (p) => (p.renders = [{ id: 'r' }]),
    ])
      expect(after(change)).toBe(look);
  });

  it('is the same again after undo, a reload and a saved file', () => {
    const p = project();
    p.items[0].x += 1;
    p.items[0].x -= 1;
    expect(lookOf(JSON.parse(JSON.stringify(p)), [stone()])).toBe(look);
    // A file can bring the same settings in another order.
    p.style = { counter: 'u:stone', color: 'SW' };
    expect(lookOf(p, [stone()])).toBe(look);
  });
});

describe('renders from a file', () => {
  const good = { id: 'r1', name: 'Evening', quote: false, look: '12-abc' };

  it('keeps good renders as they are', () => {
    expect(readRenders([good])).toEqual([good]);
  });

  it('leaves out what is not a render and fills in the rest', () => {
    expect(readRenders([null, 7, {}, { id: '"><img>' }, { id: 'r2' }])).toEqual([
      { id: 'r2', name: 'Render 1', quote: true, look: '' },
    ]);
    // Projects without renders, also those of older versions.
    expect(readRenders(undefined)).toEqual([]);
    expect(readRenders('x')).toEqual([]);
  });

  it('accepts only pictures that are inside the file', () => {
    const src = 'data:image/jpeg;base64,AAAA';
    expect(isRenderPicture({ id: 'r1', src, thumb: src })).toBe(true);
    expect(isRenderPicture({ id: 'r1', src })).toBe(false);
    expect(isRenderPicture({ id: 'r 1', src, thumb: src })).toBe(false);
    expect(isRenderPicture({ id: 'r1', src: 'https://example.com/a.jpg', thumb: src })).toBe(false);
    expect(isRenderPicture({ id: 'r1', src: src + '" onerror="x', thumb: src })).toBe(false);
    expect(isRenderPicture(null)).toBe(false);
  });
});

describe('pictures on the quote', () => {
  const rows = (renders, views) =>
    quoteLayout(renders, views)
      .big.map((b) => (b ? 'L' : 's'))
      .join('');

  it('shows the renders first and large', () => {
    expect([0, 1, 2, 3, 4].map((n) => rows(n, 0))).toEqual(['', 'L', 'LL', 'Lss', 'LssL']);
    expect([1, 2, 3].map((n) => rows(0, n))).toEqual(['L', 'ss', 'Lss']);
    expect([1, 2, 3].map((n) => rows(1, n))).toEqual(['LL', 'Lss', 'LssL']);
  });

  it('never leaves a gap beside a small picture', async () => {
    await fc.assert(
      fc.property(fc.nat(12), fc.nat(12), (renders, views) => {
        const row = rows(renders, views);
        expect(row).toHaveLength(renders + views);
        expect(row.replaceAll('ss', '')).not.toContain('s');
        // A pair is never one render and one view.
        expect(row.slice(0, renders).replaceAll('ss', '')).not.toContain('s');
      }),
    );
  });

  it('makes room for two large pictures on the first page', () => {
    expect(quoteLayout(2, 0).tight).toBe(true);
    expect(quoteLayout(1, 1).tight).toBe(true);
    expect(quoteLayout(1, 0).tight).toBe(false);
    expect(quoteLayout(0, 3).tight).toBe(false);
  });
});

it('knows when the storage is full', () => {
  expect(isFull(new DOMException('', 'QuotaExceededError'))).toBe(true);
  expect(isFull(new Error('x'))).toBe(false);
  expect(isFull(null)).toBe(false);
});
