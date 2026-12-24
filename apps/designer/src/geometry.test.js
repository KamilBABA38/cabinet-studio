import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  aim,
  attach,
  box,
  clockwise,
  cornerAngle,
  faces,
  floorArea,
  hostOf,
  inRoom,
  inside,
  isRect,
  outline,
  outOfRoom,
  overlap,
  pushSide,
  reattach,
  sameRot,
  setAngle,
  setAngleEnd,
  setLength,
  snapItem,
  span,
  splitSide,
  tangled,
  toWorld,
  touching,
} from './geometry.js';

const rect = (w = 144, d = 120) => ({ room: { w, d, h: 96 }, walls: [], items: [] });
const shape = (pts, items = []) => ({
  room: {
    w: Math.max(...pts.map((p) => p[0])),
    d: Math.max(...pts.map((p) => p[1])),
    h: 96,
    pts: pts.map(([x, y]) => ({ x, y })),
  },
  walls: [],
  items,
});
/* 12 x 12 ft with the front right quarter cut off at 45 degrees */
const angled = () =>
  shape([
    [0, 0],
    [144, 0],
    [144, 72],
    [72, 144],
    [0, 144],
  ]);
const lRoom = () =>
  shape([
    [0, 0],
    [200, 0],
    [200, 90],
    [100, 90],
    [100, 180],
    [0, 180],
  ]);
const cab = (o = {}) => ({ id: 'c', type: 'base', w: 24, d: 24, h: 34.5, z: 0, rot: 0, ...o });
const isOpen = (i) => i.type === 'window';
const snap = (P, i, x, y, k = {}) =>
  snapItem(P, faces(P), i, x, y, { hit: () => true, isOpen, ...k });
const corners = (i) =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => toWorld(i, (a * i.w) / 2, (b * i.d) / 2));

describe('walls of a room', () => {
  it('gives a rectangle the four directions items have always used', () => {
    expect(faces(rect()).map((f) => f.rot)).toEqual([0, 90, 180, 270]);
  });

  it('faces every wall into the room, whichever way it was drawn', async () => {
    const corner = fc.record({
      a: fc.integer({ min: 0, max: 359 }),
      r: fc.integer({ min: 60, max: 200 }),
    });
    await fc.assert(
      fc.property(
        fc.uniqueArray(corner, { minLength: 3, maxLength: 8, selector: (c) => c.a }),
        fc.boolean(),
        (cs, back) => {
          cs.sort((p, q) => p.a - q.a);
          let pts = cs.map(({ a, r }) => ({
            x: 300 + r * Math.cos((a * Math.PI) / 180),
            y: 300 + r * Math.sin((a * Math.PI) / 180),
          }));
          if (back) pts.reverse();
          fc.pre(!tangled(pts));
          pts = clockwise(pts);
          for (const f of faces({ room: { w: 600, d: 600, h: 96, pts } })) {
            const [x, y] = [f.c[0] + f.n[0] * 0.01, f.c[1] + f.n[1] * 0.01];
            expect(inside(pts, x, y)).toBe(true);
          }
        },
      ),
    );
  });

  it('keeps an open side between the same two corners when the order is reversed', () => {
    const p = clockwise([
      { x: 0, y: 0 },
      { x: 0, y: 100, open: true },
      { x: 100, y: 100 },
      { x: 100, y: 0 },
    ]);
    const k = p.findIndex((q) => q.open);
    expect([p[k], p[(k + 1) % 4]].map((q) => q.x + ',' + q.y).sort()).toEqual(['0,100', '100,100']);
    expect(p.filter((q) => q.open)).toHaveLength(1);
  });

  it('knows a rectangle, a tangled outline and the floor area', () => {
    expect(isRect(outline(rect().room))).toBe(true);
    expect(isRect(angled().room.pts)).toBe(false);
    expect(tangled(lRoom().room.pts)).toBe(false);
    expect(
      tangled([
        { x: 0, y: 0 },
        { x: 100, y: 100 },
        { x: 100, y: 0 },
        { x: 0, y: 100 },
      ]),
    ).toBe(true);
    expect(floorArea(lRoom().room)).toBe(200 * 90 + 100 * 90);
  });

  it('measures corners from inside the room', () => {
    const p = lRoom().room.pts;
    expect(p.map((_, k) => cornerAngle(p, k))).toEqual([90, 90, 90, 270, 90, 90]);
    expect(cornerAngle(angled().room.pts, 2)).toBeCloseTo(135);
  });
});

describe('changing walls', () => {
  it('keeps a rectangle square when one wall gets a new length', () => {
    const p = setLength(outline(rect().room), 0, 180);
    expect(isRect(p)).toBe(true);
    expect(p[2]).toMatchObject({ x: 180, y: 120 });
  });

  it('sets length and corner angle exactly at any angle', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 40, max: 300 }),
        fc.integer({ min: 50, max: 170 }),
        (len, deg) => {
          const p = setAngle(outline(rect().room), 1, deg),
            q = setLength(p, 1, len);
          expect(cornerAngle(p, 1)).toBeCloseTo(deg, 2);
          expect(Math.hypot(q[2].x - q[1].x, q[2].y - q[1].y)).toBeCloseTo(len, 2);
        },
      ),
    );
  });

  it('sets the angle at the other end and keeps the length', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 50, max: 170 }), (deg) => {
        const p = setAngleEnd(outline(rect().room), 1, deg);
        expect(cornerAngle(p, 2)).toBeCloseTo(deg, 2);
        expect(Math.hypot(p[2].x - p[1].x, p[2].y - p[1].y)).toBeCloseTo(120, 2);
      }),
    );
  });

  it('pushes a wall in without bending its neighbours', () => {
    const p = pushSide(angled().room.pts, 1, 12);
    expect(p[1]).toMatchObject({ x: 132, y: 0 });
    expect(p[2].x).toBeCloseTo(132);
    expect(p[2].y).toBeCloseTo(84);
  });

  it('adds a corner in the middle of a wall', () => {
    expect(splitSide(outline(rect().room), 0)[1]).toEqual({ x: 72, y: 0 });
  });

  it('carries cabinets and windows along with their wall', () => {
    const P = angled(),
      c = cab(),
      w = cab({ id: 'w', type: 'window', w: 20, d: 4.5 });
    Object.assign(c, snap(P, c, 100, 100));
    Object.assign(w, snap(P, w, 120, 96, { open: true }));
    P.items = [c, w];
    const list = attach(P, isOpen);
    expect(list).toHaveLength(2);
    P.room.pts = setAngle(P.room.pts, 2, 120);
    reattach(P, list);
    const f = faces(P)[2];
    expect(c.rot).toBe(f.rot);
    expect(span(c, f).d0).toBeCloseTo(0);
    expect(hostOf(w, faces(P)).key).toBe('s2');
  });
});

describe('placing', () => {
  it('sets a cabinet flat against an angled wall', () => {
    const P = angled(),
      c = cab();
    Object.assign(c, snap(P, c, 100, 98));
    expect(c.rot).toBe(135);
    expect(span(c, faces(P)[2]).d0).toBeCloseTo(0);
    expect(touching(c, faces(P)[2])).toBe(true);
    expect(outOfRoom(P.room.pts, [corners(c)], 0.2)).toBe(false);
  });

  it('puts cabinets side by side on an angled wall', () => {
    const P = angled(),
      a = cab({ id: 'a' }),
      b = cab({ id: 'b' });
    Object.assign(a, snap(P, a, 120, 84));
    P.items = [a];
    Object.assign(b, snap(P, b, 101, 101));
    const f = faces(P)[2];
    expect(Math.abs(span(b, f).s0 - span(a, f).s1)).toBeLessThan(0.01);
    expect(overlap(corners(a), corners(b), 0.2)).toBe(false);
  });

  it('never pushes a cabinet through a wall it stands against', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 144 }), fc.integer({ min: 0, max: 144 }), (x, y) => {
        const P = angled();
        fc.pre(inside(P.room.pts, x, y));
        const c = cab();
        Object.assign(c, snap(P, c, x, y));
        if (faces(P).some((f) => sameRot(f.rot, c.rot) && touching(c, f)))
          expect(outOfRoom(P.room.pts, [corners(c)], 0.2)).toBe(false);
      }),
    );
  });

  it('fits a corner cabinet into square corners, also behind an inner wall', () => {
    const P = lRoom(),
      c = cab({ w: 36, d: 36 });
    Object.assign(c, snap(P, c, 190, 10, { corner: true }));
    expect(box(c)).toEqual({ x0: 164, x1: 200, y0: 0, y1: 36 });
    P.walls = [{ id: 'k', ax: 120, ay: 0, bx: 120, by: 60, t: 4.5 }];
    Object.assign(c, snap(P, c, 140, 15, { corner: true }));
    expect(box(c).x0).toBeCloseTo(122.25);
  });

  it('puts windows into the wall and keeps them on it', () => {
    const P = lRoom(),
      w = cab({ type: 'window', w: 36, d: 4.5 });
    Object.assign(w, snap(P, w, 104, 95, { open: true }));
    const f = hostOf(w, faces(P));
    expect(f.key).toBe('s3');
    expect(span(w, f).s0).toBeGreaterThanOrEqual(0);
    expect(span(w, f).s1).toBeLessThanOrEqual(f.len);
  });

  it('knows what is outside an L-shaped room', () => {
    const P = lRoom();
    expect(inRoom(P.room, 150, 45)).toBe(true);
    expect(inRoom(P.room, 150, 130)).toBe(false);
    expect(outOfRoom(P.room.pts, [corners(cab({ x: 100, y: 90 }))], 0.2)).toBe(true);
    expect(outOfRoom(P.room.pts, [corners(cab({ x: 88, y: 102 }))], 0.2)).toBe(false);
  });
});

describe('drawing a wall', () => {
  it('snaps to tidy angles and whole inches', () => {
    const p = aim({ x: 0, y: 0 }, 100, 97, { step: 45 });
    expect(p.x).toBeCloseTo(p.y);
    expect(p.x).toBeCloseTo(Math.round(p.x));
  });

  it('allows any angle when snapping is off', () => {
    const p = aim({ x: 0, y: 0 }, 100, 37, { step: 0 });
    expect(p.y / p.x).toBeCloseTo(0.37, 3);
  });

  it('lines up with the first corner and stops at other walls', () => {
    expect(aim({ x: 100, y: 80 }, 2, 81, { step: 90, guides: [{ x: 0, y: 0 }] }).x).toBeCloseTo(0);
    expect(aim({ x: 60, y: 0 }, 61, 118, { step: 90, F: faces(rect()) }).y).toBeCloseTo(120);
  });
});
