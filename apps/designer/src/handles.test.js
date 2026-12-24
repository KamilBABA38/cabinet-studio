import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { FACE, FINISHES, PANEL, SHAPES, handleMark, handleName, handlesOn } from './handles.js';
import { readShared, shareable } from './links/share.js';

const door = { k: 'door', x: 0, y: 4.5, w: 15, h: 23, hinge: 'L', hp: 'top' },
  drawer = { k: 'drawer', x: 0, y: 28, w: 18, h: 6.75 };

describe('handles on a front', () => {
  it('are the slim bars of older designs when no shape was chosen, exactly where they were', () => {
    /* the numbers that view3d.js used before there were shapes */
    expect(handlesOn('bar', door)).toEqual([
      {
        kind: 'bar',
        x: 7.5 + 7.375 - 1.2,
        y: 16 + 11.375 - 2.75 - 2,
        l: 5.5,
        lies: false,
        z: 0.75,
        out: 1,
      },
    ]);
    expect(handlesOn('bar', drawer)).toEqual([
      { kind: 'bar', x: 9, y: 31.375, l: 6, lies: true, z: 0.75 },
    ]);
    expect(handlesOn('bar', { ...drawer, k: 'pull', h: 23 })[0].y).toBeCloseTo(
      28 + 11.5 + 11.375 - 2.6,
    );
    expect(handlesOn('bar', door, true)[0].x).toBeCloseTo(7.5 + 7.375 - 1.6);
    expect(handlesOn(undefined, door)).toEqual(handlesOn('bar', door));
  });
  it('are knobs on doors and cups on drawers when both are wanted', () => {
    expect(handlesOn('cup', door)[0].kind).toBe('knob');
    expect(handlesOn('cup', drawer)[0].kind).toBe('cup');
    expect(handlesOn('mixed', drawer)[0].kind).toBe('bar');
    /* on the panel of a drawer, but on the frame of a door */
    expect(handlesOn('cup', drawer)[0].z).toBe(PANEL);
    expect(handlesOn('cup', drawer, true)[0].z).toBe(FACE);
    expect(handlesOn('cup', door)[0].z).toBe(FACE);
  });
  it('are two knobs on a wide drawer', () => {
    expect(handlesOn('knob', drawer)).toHaveLength(1);
    const two = handlesOn('knob', { ...drawer, w: 30 });
    expect(two).toHaveLength(2);
    expect(two[0].x + two[1].x).toBeCloseTo(30);
  });
  it('are never on a front that does not open', () => {
    for (const shape of Object.keys(SHAPES))
      for (const k of ['blank', 'blankx', 'false', 'oven', 'micro'])
        expect(handlesOn(shape, { ...door, k })).toEqual([]);
  });
  it('stay on their front, away from the hinges, where the user wants them', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(...Object.keys(SHAPES)),
        fc.constantFrom('L', 'R'),
        fc.constantFrom('top', 'mid', 'bot'),
        fc.double({ min: 8, max: 24, noNaN: true }),
        fc.double({ min: 11, max: 90, noNaN: true }),
        fc.boolean(),
        (shape, hinge, hp, w, h, slab) => {
          const f = { ...door, hinge, hp, w, h },
            [p] = handlesOn(shape, f, slab),
            half = p.kind === 'edge' ? 0 : 0.2;
          expect(p.x - half).toBeGreaterThanOrEqual(f.x);
          expect(p.x + half).toBeLessThanOrEqual(f.x + w);
          expect(p.y - p.l / 2).toBeGreaterThanOrEqual(f.y);
          expect(p.y + p.l / 2).toBeLessThanOrEqual(f.y + h);
          expect(p.x > f.x + w / 2).toBe(hinge === 'L');
          const mid = f.y + h / 2;
          if (hp === 'mid') expect(p.y).toBeCloseTo(mid);
          else expect(p.y > mid).toBe(hp === 'top');
        },
      ),
    );
  });
  it('are drawn with numbers only', () => {
    for (const shape of Object.keys(SHAPES))
      for (const f of [door, { ...door, hinge: 'R' }, drawer, { ...drawer, k: 'pull', h: 23 }])
        for (const p of handlesOn(shape, f)) {
          const s = handleMark(p, 34.5);
          expect(s).toContain('class="dk"');
          expect(s).not.toMatch(/NaN|undefined/);
        }
  });
});

describe('the finish of the handles', () => {
  it('has the old ones first in line, unchanged', () => {
    expect(Object.keys(FINISHES)[0]).toBe('black');
    expect(FINISHES.black).toMatchObject({ color: '#141517', metal: 0.4, rough: 0.38 });
    expect(FINISHES.brass).toMatchObject({ color: '#b98f45', metal: 1, rough: 0.26 });
    expect(FINISHES.nickel).toMatchObject({ color: '#c3c5c7', metal: 1, rough: 0.26 });
  });
  it('is on the price list with the shape', () => {
    expect(handleName({ handle: 'brass' })).toBe('Slim bar pulls, brass');
    expect(handleName({ handle: 'champagne', hshape: 'cup' })).toBe(
      'Cup pulls and knobs, champagne bronze',
    );
    expect(handleName({ handle: 'none', hshape: 'cup' })).toBe('None');
    expect(handleName({ handle: 'toString', hshape: 'toString' })).toBe(
      'Slim bar pulls, matte black',
    );
  });
  it('and the shape are in the link for a customer', () => {
    const style = { handle: 'gold', hshape: 'arch', paint: '#a1b2c3', counter: 'goldvein' },
      sent = shareable({ room: { w: 9, d: 9, h: 96 }, walls: [], items: [], opts: {}, style }, []);
    expect(readShared(JSON.parse(JSON.stringify(sent))).style).toMatchObject(style);
  });
});
