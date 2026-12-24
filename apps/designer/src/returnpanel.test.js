import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { toWorld } from './geometry.js';
import { shareable, readShared } from './links/share.js';
import { mirrored } from './mirror.js';
import { returnBoards, returnSide } from './returnpanel.js';

const panel = (more = {}) => ({
    id: 'p',
    src: 'cab',
    code: 'DWR3',
    type: 'filler',
    w: 3,
    d: 24,
    h: 34.5,
    x: 50,
    y: 12,
    z: 0,
    rot: 0,
    ...more,
  }),
  /* a dishwasher whose middle is `along` inches to the right of the panel, seen from the front */
  dish = (p, along) => {
    const [x, y] = toWorld(p, along, 0);
    return { id: 'd', type: 'dish', w: 24, d: 24, h: 34.5, x, y, z: 0, rot: p.rot };
  };

describe('the dishwasher return panel', () => {
  it('has its side away from the dishwasher, whichever way it faces', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 359 }),
        fc.double({ min: 0, max: 1.5, noNaN: true }),
        (rot, gap) => {
          const p = panel({ rot });
          expect(returnSide(p, [dish(p, 13.5 + gap)])).toBe('L');
          expect(returnSide(p, [dish(p, -13.5 - gap)])).toBe('R');
        },
      ),
    );
  });
  it('is where the user wants it, and on the left when no dishwasher is near', () => {
    const p = panel();
    expect(returnSide(panel({ ret: 'R' }), [dish(p, 13.5)])).toBe('R');
    expect(returnSide(p, [])).toBe('L');
    expect(returnSide(p, [dish(p, -60)])).toBe('L');
  });
  it('is not for real fillers and other items', () => {
    expect(returnSide(panel({ code: 'WF342' }))).toBeNull();
    expect(returnSide(panel({ code: 'WF342', ret: 'R' }))).toBeNull();
    expect(returnSide(panel({ code: 'B24', type: 'base' }))).toBeNull();
  });
  it('has a strip as wide as the item and a panel behind it to the back', () => {
    const { strip, side } = returnBoards(panel(), 'L', 0.75);
    expect(strip).toEqual([-1.5, 10.5, 1.5, 11.25]);
    expect(side).toEqual([-1.25, -12, -0.75, 10.5]);
    expect(returnBoards(panel(), 'R', 0.75).side).toEqual([0.75, -12, 1.25, 10.5]);
  });
  it('stays inside the item, also when it was cut narrow', async () => {
    await fc.assert(
      fc.property(
        fc.double({ min: 0.2, max: 6, noNaN: true }),
        fc.constantFrom('L', 'R'),
        (w, at) => {
          const { side } = returnBoards(panel({ w }), at);
          expect(side[0]).toBeGreaterThanOrEqual(-w / 2 - 1e-9);
          expect(side[2]).toBeLessThanOrEqual(w / 2 + 1e-9);
          expect(side[2]).toBeGreaterThan(side[0]);
        },
      ),
    );
  });
  it('changes sides in the mirror', () => {
    const turn = (p) =>
      mirrored({ room: { w: 156, d: 150, h: 96 }, items: [p], walls: [], notes: [] }, () => false)
        .items[0];
    expect(turn(panel({ ret: 'L' })).ret).toBe('R');
    expect(turn(panel())).not.toHaveProperty('ret');
  });
  it('keeps its side in a link for a customer, which has no codes', () => {
    const p = panel(),
      P = {
        room: { w: 156, d: 150, h: 96 },
        style: {},
        opts: {},
        walls: [],
        items: [p, dish(p, -13.5)],
      },
      sent = shareable(P, []),
      [got] = readShared(JSON.parse(JSON.stringify(sent))).items;
    expect(JSON.stringify(sent)).not.toContain('DWR');
    expect(returnSide(got, [])).toBe('R');
  });
});
