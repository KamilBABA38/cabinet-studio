import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { connected, pullCorner, pullRoomCorner, snapMove, snapPoints } from './wallmove.js';

const w = (id, ax, ay, bx, by, t = 4.5) => ({ id, ax, ay, bx, by, t, h: null }),
  P = (...walls) => ({ room: { w: 156, d: 150, h: 96 }, walls, items: [] }),
  box = (x, y, a, b) => [
    w('1', x, y, x + a, y),
    w('2', x + a, y, x + a, y + b),
    w('3', x + a, y + b, x, y + b),
    w('4', x, y + b, x, y),
  ],
  size = (q) => Math.hypot(q.bx - q.ax, q.by - q.ay);

describe('what moves with a wall', () => {
  it('is nothing when it stands by itself', () => {
    const p = P(w('a', 40, 40, 90, 40), w('b', 40, 60, 90, 60));
    expect(connected(p, 'a')).toEqual({ room: false, walls: new Set(['a']) });
    expect(connected(p, 'room')).toEqual({ room: true, walls: new Set() });
  });
  it('is every wall it reaches, at corners and against sides', () => {
    const p = P(...box(300, 0, 100, 90), w('in', 350, 2.25, 350, 40), w('far', 500, 0, 500, 90));
    for (const id of ['1', '3', 'in'])
      expect(connected(p, id)).toEqual({
        room: false,
        walls: new Set(['1', '2', '3', '4', 'in']),
      });
  });
  it('is the room too when a wall touches it from inside or from outside', () => {
    const p = P(w('in', 60, 0, 60, 50), w('out', 160.5, 40, 260, 40));
    for (const id of ['in', 'out', 'room'])
      expect(connected(p, id)).toEqual({ room: true, walls: new Set(['in', 'out']) });
  });
});

describe('a moved wall', () => {
  it('goes in whole inches, and lines up with walls close by', () => {
    const p = P(w('a', 40, 40, 90, 40)),
      s = snapPoints(p, connected(p, 'a'));
    expect(snapMove(s, 10.4, 20.3, 0.5)).toEqual([10, 20]);
    /* its left end against the left wall of the room */
    expect(snapMove(s, -38.9, 20.3, 3)[0]).toBeCloseTo(-40, 6);
  });
});

describe('pulling a corner', () => {
  it('keeps a drawn room square and connected', async () => {
    const d = fc.integer({ min: -40, max: 80 });
    await fc.assert(
      fc.property(d, d, fc.constantFrom('1', '2', '3', '4'), (dx, dy, id) => {
        const W = box(300, 0, 100, 90),
          at = W.find((q) => q.id === id),
          to = [at.bx + dx, at.by + dy];
        expect(pullCorner(W, id, 'b', dx, dy)).toBe(true);
        expect([at.bx, at.by][0]).toBeCloseTo(to[0], 6);
        expect([at.bx, at.by][1]).toBeCloseTo(to[1], 6);
        expect(size(W[0])).toBeCloseTo(size(W[2]), 6);
        expect(size(W[1])).toBeCloseTo(size(W[3]), 6);
        W.forEach((q, k) => {
          const n = W[(k + 1) % 4];
          expect(Math.hypot(q.bx - n.ax, q.by - n.ay)).toBeLessThan(1e-6);
        });
      }),
    );
  });
  it('leaves a loose end and an angled corner to the free drag', () => {
    const W = [w('a', 0, 0, 50, 0), w('b', 50, 0, 80, 30)];
    expect(pullCorner(W, 'a', 'a', 5, 5)).toBe(false);
    expect(pullCorner(W, 'a', 'b', 5, 5)).toBe(false);
    expect(W[0]).toEqual(w('a', 0, 0, 50, 0));
  });
  it('keeps the outside walls square', () => {
    const q = pullRoomCorner({ w: 156, d: 150 }, 2, 10, -20);
    expect(q.map((v) => [v.x, v.y].map((n) => Math.round(n * 1e6) / 1e6 + 0))).toEqual([
      [0, 0],
      [166, 0],
      [166, 130],
      [0, 130],
    ]);
    const pts = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 60, y: 80 },
    ];
    expect(pullRoomCorner({ pts }, 0, 5, 5)).toBeNull();
  });
});
