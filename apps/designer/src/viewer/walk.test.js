import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { box, roomOfWalls } from '../geometry.js';
import { BODY, ground, inTheWay, near, step } from './walk.js';

const wall = (id, ax, ay, bx, by) => ({ id, ax, ay, bx, by, t: 4.5 }),
  item = (type, x, y, w, d, more) => ({ type, x, y, z: 0, w, h: 34.5, d, rot: 0, ...more });
const freeIn = (P) =>
  ground(P, {
    boxOf: box,
    solid: (i) => i.type !== 'door' && inTheWay(i),
    passage: (i) => i.type === 'door',
  });
/* two rooms that the user drew, with a door between them and an island in the first */
const drawn = () => {
  const P = {
    room: { w: 200, d: 150, h: 96 },
    walls: [
      wall('a', 0, 0, 200, 0),
      wall('b', 200, 0, 200, 150),
      wall('c', 200, 150, 0, 150),
      wall('d', 0, 150, 0, 0),
      wall('e', 200, 0, 350, 0),
      wall('f', 350, 0, 350, 150),
      wall('g', 350, 150, 200, 150),
    ],
    items: [
      item('base', 100, 75, 48, 24),
      item('wall', 40, 12, 36, 12, { z: 54 }),
      item('fridge', 60, 100, 36, 30, { z: 70 }),
      item('door', 200, 75, 32, 4.5, { rot: 90, h: 80 }),
    ],
  };
  P.room.pts = roomOfWalls({ ...P, items: [] });
  return P;
};

describe('walking in walls that the user drew', () => {
  const free = freeIn(drawn());
  it('stays out of walls, cabinets and the yard', () => {
    expect(free(30, 75)).toBe(true);
    expect(free(100, 75)).toBe(false);
    expect(free(100, 75 + 12 + BODY - 1)).toBe(false);
    expect(free(4, 75)).toBe(false);
    expect(free(-50, 75)).toBe(false);
    /* under something that hangs above the head */
    expect(free(60, 110)).toBe(true);
  });
  it('goes through the door to the next room and not through the wall beside it', () => {
    let at = [160, 75];
    for (let k = 0; k < 100; k++) at = step(free, at, 0, 1);
    expect(at[0]).toBeGreaterThan(250);
    at = [160, 125];
    for (let k = 0; k < 100; k++) at = step(free, at, 0, 1);
    expect(at[0]).toBeLessThan(200);
  });
  it('slides along a wall', () => {
    let at = [30, 30];
    for (let k = 0; k < 60; k++) at = step(free, at, -Math.PI / 4, 1);
    expect(at[0]).toBeGreaterThan(60);
    expect(free(...at)).toBe(true);
  });
  it('never ends in something, wherever a person walks', async () => {
    const some = fc.record({ a: fc.double({ min: 0, max: 7, noNaN: true }), n: fc.nat(40) });
    await fc.assert(
      fc.property(fc.array(some, { maxLength: 30 }), (way) => {
        let at = [30, 75];
        for (const { a, n } of way) for (let k = 0; k < n; k++) at = step(free, at, a, 3);
        expect(free(...at)).toBe(true);
      }),
    );
  });
  it('finds a free place beside a cabinet, and lets somebody out who stands in one', () => {
    const at = near(free, [100, 75]);
    expect(free(...at)).toBe(true);
    expect(near(free, [900, 900])).toBeNull();
    expect(step(free, [100, 75], 0, 3)).toEqual([103, 75]);
  });
});
