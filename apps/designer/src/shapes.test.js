import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  endsAt,
  faces,
  floorArea,
  isRect,
  joinWalls,
  openEnds,
  tangled,
  wallFloors,
} from './geometry.js';
import {
  LEAST,
  covers,
  dragShape,
  isShape,
  moveShape,
  shapeRoom,
  shapeWalls,
  solidSides,
} from './shapes.js';

const kinds = fc.constantFrom('l', 'u', 'box'),
  count = { l: 2, u: 3, box: 4 },
  size = fc.integer({ min: LEAST, max: 400 }),
  turns = fc.integer({ min: 0, max: 9 }),
  room = (walls = []) => ({ room: { w: 144, d: 120, h: 96 }, walls, items: [] }),
  /* what the app does with a shape next to a room */
  add = (P, b, solid) => {
    const walls = shapeWalls(b, solid, faces(P)).map((w, j) => ({
      id: `n${P.walls.length}-${j}`,
      ...w,
      t: 4.5,
      h: null,
    }));
    P.walls.push(...walls);
    joinWalls(
      P.walls,
      walls.map((w) => w.id),
    );
    return walls;
  },
  areas = (P) => wallFloors(P).map((p) => Math.round(floorArea({ pts: p })));

describe('a shape', () => {
  it('has the right walls, and turning moves them to the next side', () => {
    expect(solidSides('l')).toEqual([true, false, false, true]);
    expect(solidSides('l', 1)).toEqual([true, true, false, false]);
    expect(solidSides('u')).toEqual([true, true, false, true]);
    expect(solidSides('u', 2)).toEqual([false, true, true, true]);
    expect(solidSides('box', 3)).toEqual([true, true, true, true]);
    expect(['l', 'u', 'box', 'wall', 'note'].filter(isShape)).toEqual(['l', 'u', 'box']);
  });
  it('becomes a room of its exact size, with open sides where it has no wall', async () => {
    await fc.assert(
      fc.property(kinds, turns, size, size, (k, turn, w, d) => {
        const p = shapeRoom({ x: 30, y: -50, w, d }, solidSides(k, turn));
        expect(floorArea({ pts: p })).toBe(w * d);
        expect(p.filter((q) => !q.open)).toHaveLength(count[k]);
        expect(isRect(p)).toBe(k === 'box');
        /* the walls hang together: one opening at most */
        expect(openEnds(p)).toHaveLength(k === 'box' ? 0 : 2);
        if (w * d >= 200) expect(tangled(p)).toBe(false);
      }),
    );
  });
  it('gets connected walls around its floor when it stands alone', async () => {
    await fc.assert(
      fc.property(
        kinds,
        turns,
        fc.integer({ min: 24, max: 400 }),
        fc.integer({ min: 24, max: 400 }),
        (k, turn, w, d) => {
          const P = room(),
            walls = add(P, { x: 400, y: 30, w, d }, solidSides(k, turn));
          expect(walls).toHaveLength(count[k]);
          const loose = walls
            .flatMap((q) => [
              { x: q.ax, y: q.ay },
              { x: q.bx, y: q.by },
            ])
            .filter((q) => endsAt(walls, q).length === 1);
          expect(loose).toHaveLength(k === 'box' ? 0 : 2);
          expect(wallFloors(P)).toHaveLength(1);
          /* seen from inside, every wall has the length that was asked for */
          const inside = faces(P).filter(
            (f) =>
              f.wall &&
              f.c[0] > 399 &&
              f.c[0] < 401 + w &&
              f.c[1] > 29 &&
              f.c[1] < 31 + d &&
              (f.c[0] - 400 - w / 2) * f.n[0] + (f.c[1] - 30 - d / 2) * f.n[1] < 0,
          );
          expect(inside).toHaveLength(count[k]);
          for (const f of inside) expect(f.len).toBeCloseTo(f.rot % 180 ? d : w, 6);
        },
      ),
    );
  });
});

describe('placing a shape next to walls', () => {
  const right = 144 + 4.5; /* the outside of the right wall */
  it('has whole inches where there is nothing to snap to', () => {
    expect(moveShape({ w: 99, d: 60 }, 300.3, 200.2, { solid: solidSides('box') })).toEqual({
      x: 251,
      y: 170,
      w: 99,
      d: 60,
    });
    const o = { solid: solidSides('box') };
    expect(dragShape([10.2, 20.4], [110.4, 90.1], o)).toEqual({ x: 10, y: 20, w: 100, d: 70 });
    expect(dragShape([110.4, 90.1], [10.2, 20.4], o)).toEqual({ x: 10, y: 20, w: 100, d: 70 });
  });
  it('puts an open side against the outside of a room', () => {
    const P = room(),
      /* a U that opens to the left */
      solid = solidSides('u', 1),
      b = dragShape([146, 2], [250, 118], { solid, F: faces(P), tol: 5 });
    expect(solid).toEqual([true, true, true, false]);
    expect([b.x, b.y, b.d]).toEqual([right, 0, 120]);
    const walls = add(P, b, solid);
    expect(walls).toHaveLength(3);
    expect(Math.min(...walls.flatMap((w) => [w.ax, w.bx]))).toBe(right);
    /* from the wall of the room to the middle of the new wall */
    expect(areas(P)).toEqual([Math.round((b.w + 2.25) * 124.5)]);
  });
  it('gives a box beside a room four walls of its own', () => {
    const P = room(),
      solid = solidSides('box'),
      b = moveShape({ w: 100, d: 120 }, 205, 61, { solid, F: faces(P), tol: 5 });
    expect([b.x, b.y]).toEqual([right + 4.5, 0]);
    expect(add(P, b, solid)).toHaveLength(4);
    expect(areas(P)).toHaveLength(1);
  });
  it('shares the walls of the room when it stands in a corner of it', () => {
    const P = room(),
      solid = solidSides('box'),
      b = dragShape([1, 1], [48, 36], { solid, F: faces(P), tol: 4 }),
      walls = add(P, b, solid);
    expect(b).toEqual({ x: 0, y: 0, w: 48, d: 36 });
    expect(walls).toHaveLength(2);
    /* they start at the walls of the room */
    expect(walls.map((w) => [w.ax, w.ay, w.bx, w.by])).toEqual([
      [50.25, 0, 50.25, 38.25],
      [50.25, 38.25, 0, 38.25],
    ]);
  });
  it('makes nothing where all walls are there already', () => {
    expect(shapeWalls({ x: 0, y: 0, w: 144, d: 120 }, solidSides('u'), faces(room()))).toEqual([]);
  });
  it('shares a wall with a shape that was added before, whatever their depths', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 40, max: 200 }),
        fc.integer({ min: 40, max: 200 }),
        fc.integer({ min: 0, max: 60 }),
        (d1, d2, down) => {
          /* a rest shorter than a joint is not worth a wall */
          fc.pre(down < d1 - 12 && Math.abs(d2 + down - d1) > 12);
          fc.pre(down === 0 || down > 12);
          const P = room(),
            solid = solidSides('box');
          add(P, { x: 300, y: 0, w: 100, d: d1 }, solid);
          const b = moveShape({ w: 90, d: d2 }, 450, down + d2 / 2, {
            solid,
            F: faces(P),
            tol: 3,
          });
          expect(b.x).toBe(404.5);
          const walls = add(P, b, solid);
          expect(walls).toHaveLength(d2 + down > d1 ? 4 : 3);
          expect(wallFloors(P)).toHaveLength(2);
        },
      ),
    );
  });
  it('knows when it goes around a whole room', () => {
    const p = shapeRoom({ x: 0, y: 0, w: 144, d: 120 }, solidSides('l'));
    expect(covers({ x: -5, y: -5, w: 160, d: 130 }, p)).toBe(true);
    expect(covers({ x: 5, y: -5, w: 160, d: 130 }, p)).toBe(false);
  });
});
