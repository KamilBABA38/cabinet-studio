import * as G from './geometry.js';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  aim,
  at,
  attach,
  box,
  clockwise,
  cornerAngle,
  extendOutline,
  faces,
  floorArea,
  hostOf,
  inRoom,
  noRoomWall,
  inside,
  isRect,
  joinWalls,
  openEnds,
  openRoom,
  outline,
  outsideFace,
  roomSide,
  outOfRoom,
  overlap,
  pushSide,
  pushWall,
  reattach,
  sameRot,
  setAngle,
  setAngleEnd,
  setLength,
  snapItem,
  span,
  splitSide,
  stretchWall,
  tangled,
  teesOn,
  toWorld,
  touching,
  wallFloors,
  wallQuad,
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
            /* right at the wall: a made-up room can be thinner than a hundredth of an inch */
            const [x, y] = [f.c[0] + f.n[0] * 1e-6, f.c[1] + f.n[1] * 1e-6];
            expect(inside(pts, x, y)).toBe(true);
          }
        },
      ),
      {
        examples: [
          [
            [
              { a: 185, r: 197 },
              { a: 191, r: 145 },
              { a: 196, r: 121 },
              { a: 197, r: 118 },
              { a: 330, r: 167 },
            ],
            true,
          ],
        ],
      },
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

  it('has no wall at an open side of a room, and none at all around the floor of drawn walls', () => {
    const pts = [
        { x: 0, y: 0 },
        { x: 100, y: 0, open: true },
        { x: 100, y: 80 },
        { x: 0, y: 80 },
      ],
      room = { w: 100, d: 80, h: 96, pts };
    expect(noRoomWall(room, 50, 40, 0.3)).toBe(true);
    expect(noRoomWall(room, 50, -0.5, 0.3)).toBe(false);
    expect(noRoomWall(room, 100.5, 40, 0.3)).toBe(true);
    expect(noRoomWall({ w: 100, d: 80, h: 96 }, 100.5, 40, 0.3)).toBe(false);
    /* an island that stands past the largest floor */
    expect(noRoomWall({ ...room, free: true }, 50, -0.5, 0.3)).toBe(true);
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

const inner = (id, ax, ay, bx, by, t = 4.5) => ({ id, ax, ay, bx, by, t, h: null });
const seg = (f) => [f.a.x, f.a.y, f.b.x, f.b.y].map((v) => Math.round(v * 1e3) / 1e3);
const withWalls = (...walls) => ({ ...rect(200, 200), walls });

describe('inner walls that are connected', () => {
  it('meet in one clean corner, whichever way they were drawn', () => {
    const a = inner('a', 50, 100, 50, 50),
      b = inner('b', 50, 50, 120, 50);
    for (const [p, q] of [
      [a, b],
      [inner('a', 50, 50, 50, 100), b],
      [a, inner('b', 120, 50, 50, 50)],
    ]) {
      const F = faces(withWalls(p, q)).filter((f) => f.wall),
        all = F.map(seg);
      /* the inside corner is at 52.25, 52.25 and the outside one at 47.75, 47.75 */
      for (const c of [52.25, 47.75])
        expect(
          all.filter((s) => (s[0] === c && s[1] === c) || (s[2] === c && s[3] === c)),
        ).toHaveLength(2);
    }
  });
  it('keep a wall alone exactly as it was', () => {
    expect(wallQuad(inner('a', 0, 0, 40, 0))).toEqual([
      [0, -2.25],
      [40, -2.25],
      [40, 2.25],
      [0, 2.25],
    ]);
  });
  it('share the same corner points at any angle', async () => {
    await fc.assert(
      fc.property(
        /* sharper corners are cut off, so that they do not grow a spike */
        fc.integer({ min: 40, max: 320 }),
        fc.integer({ min: 0, max: 359 }),
        fc.constantFrom(3, 4.5, 6),
        (turn, rot, t) => {
          fc.pre(Math.abs(turn - 180) > (t === 4.5 ? 3 : 15));
          const dir = (d, l) => [
              Math.cos((d * Math.PI) / 180) * l,
              Math.sin((d * Math.PI) / 180) * l,
            ],
            [x, y] = dir(rot, 90),
            [u, v] = dir(rot + turn, 90),
            W = [inner('a', 0, 0, x, y), inner('b', 0, 0, u, v, t)],
            A = wallQuad(W[0], W),
            B = wallQuad(W[1], W),
            far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
          expect(far(A[3], B[0])).toBeLessThan(1e-6);
          expect(far(A[0], B[3])).toBeLessThan(1e-6);
        },
      ),
    );
  });
  it('close a small gap and keep both directions', () => {
    const W = [inner('a', 50, 120, 50, 52), inner('b', 53, 50, 140, 50)];
    joinWalls(W, ['b']);
    expect([W[0].bx, W[0].by, W[1].ax, W[1].ay]).toEqual([50, 50, 50, 50]);
    expect([W[0].ax, W[1].by]).toEqual([50, 50]);
  });
  it('run up to the side of another wall, and leave far walls alone', () => {
    const W = [
      inner('a', 0, 100, 200, 100),
      inner('b', 80, 20, 80, 95),
      inner('c', 150, 20, 150, 80),
    ];
    joinWalls(W, ['b', 'c']);
    expect(W[1].by).toBe(97.75);
    expect(W[2].by).toBe(80);
    expect(teesOn(W, 'a').map((q) => q.w.id)).toEqual(['b']);
  });
  it('stay connected when one of them moves', () => {
    const W = [
      inner('a', 0, 100, 100, 100),
      inner('b', 100, 100, 100, 180),
      inner('c', 40, 20, 40, 97.75),
    ];
    pushWall(W, 'a', -10);
    expect([W[0].ay, W[0].by, W[1].ax, W[1].ay, W[1].by, W[2].by]).toEqual([
      90, 90, 100, 90, 180, 87.75,
    ]);
  });
  it('move along when a wall gets a new length', () => {
    const W = [
      inner('a', 0, 0, 100, 0),
      inner('b', 100, 0, 100, 80),
      inner('c', 100, 80, 60, 80),
      inner('d', 0, 0, 0, 50),
    ];
    stretchWall(W, 'a', 120);
    expect([W[0].bx, W[1].ax, W[1].bx, W[2].ax, W[2].bx, W[3].bx]).toEqual([
      120, 120, 120, 120, 80, 0,
    ]);
  });
});

describe('rooms with one, two or three walls', () => {
  const pts = (...p) => p.map(([x, y]) => ({ x, y }));
  const solid = (p) => faces({ room: { pts: p, h: 96 }, walls: [] }).filter((f) => !f.open);
  it('has one face for every wall that was drawn', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(
          [
            [0, 0],
            [150, 0],
          ],
          [
            [150, 0],
            [0, 0],
          ],
          [
            [0, 0],
            [0, 90],
          ],
          [
            [0, 90],
            [0, 0],
          ],
        ),
        fc.constantFrom(
          [],
          [[150, 90]],
          [
            [150, 90],
            [0, 90],
          ],
        ),
        (one, more) => {
          const horizontal = one[0][1] === one[1][1] && one[1][0] === 150,
            line = horizontal ? [...one, ...more] : one,
            room = openRoom(pts(...line));
          expect(tangled(room)).toBe(false);
          expect(floorArea({ pts: room })).toBeGreaterThan(5000);
          expect(solid(room)).toHaveLength(line.length - 1);
        },
      ),
    );
  });
  it('gives two walls the whole floor between them', () => {
    expect(floorArea({ pts: openRoom(pts([0, 120], [0, 0], [150, 0])) })).toBe(150 * 120);
  });
  it('goes on from either open end and closes the room', () => {
    const room = openRoom(pts([0, 120], [0, 0], [150, 0])),
      E = openEnds(room);
    expect(E.map((e) => [e.x, e.y]).sort()).toEqual([
      [0, 120],
      [150, 0],
    ]);
    const from = (p, x, y) => openEnds(p).find((e) => e.x === x && e.y === y),
      three = extendOutline(room, from(room, 150, 0), pts([150, 120]));
    expect(solid(three)).toHaveLength(3);
    expect(floorArea({ pts: three })).toBe(150 * 120);
    const other = extendOutline(room, from(room, 0, 120), pts([150, 120]));
    expect(solid(other)).toHaveLength(3);
    const all = extendOutline(three, from(three, 0, 120), pts([150, 120]));
    expect(all.some((q) => q.open)).toBe(false);
    expect(solid(all)).toHaveLength(4);
  });
  it('refuses to go on across its own walls', () => {
    const room = openRoom(pts([0, 120], [0, 0], [150, 0])),
      e = openEnds(room).find((q) => q.x === 150);
    expect(extendOutline(room, e, pts([75, 60], [75, -60]))).toBeNull();
  });
});

describe('floors of walls outside the room', () => {
  it('gives every wall outside the room a floor, and none to walls inside it', () => {
    expect(wallFloors(withWalls(inner('a', 50, 50, 120, 50)))).toHaveLength(0);
    const [f] = wallFloors(withWalls(inner('a', 300, 0, 400, 0)));
    expect(floorArea({ pts: f })).toBe(100 * 120);
  });
  it('gives connected walls one floor, in whatever order they were drawn', () => {
    const W = [
      inner('b', 300, 0, 430, 0),
      inner('c', 430, 100, 430, 0),
      inner('a', 300, 100, 300, 0),
    ];
    const F = wallFloors(withWalls(...W));
    expect(F).toHaveLength(1);
    expect(floorArea({ pts: F[0] })).toBe(130 * 100);
    expect(F[0].filter((q) => q.open)).toHaveLength(1);
    const L = wallFloors(withWalls(W[0], W[2]));
    expect(floorArea({ pts: L[0] })).toBe(130 * 100);
  });
  it('knows the outside walls of a room that the user drew', () => {
    const P = withWalls(
        inner('a', 300, 0, 400, 0),
        inner('b', 400, 0, 400, 90),
        inner('c', 400, 90, 300, 90),
        inner('d', 300, 90, 300, 0),
        inner('m', 350, 0, 350, 45),
      ),
      F = faces(P);
    for (const f of F.filter((q) => 'abcd'.includes(q.wall))) {
      const side = roomSide(P, f, F);
      expect([f.key, f.twin]).toContain(side.key);
      expect(wallFloors(P).some((p) => inside(p, ...at(side, side.len / 2, 3)))).toBe(true);
    }
    /* a wall inside the room never hides */
    for (const f of F.filter((q) => q.wall === 'm')) expect(roomSide(P, f, F)).toBeNull();
    expect(roomSide(P, F[0], F)).toBe(F[0]);
  });
  it('knows which windows look outside, from either side of a wall', () => {
    const W = [
        inner('a', 300, 0, 400, 0),
        inner('b', 400, 0, 400, 90),
        inner('c', 400, 90, 300, 90),
        inner('d', 300, 90, 300, 0),
      ],
      P = withWalls(...W),
      F = faces(P),
      side = (id, inwards) =>
        F.filter((f) => f.wall === id).find(
          (f) => inside(wallFloors(P)[0], ...at(f, 40, 3)) === inwards,
        ),
      window = (f) => {
        const [x, y] = at(f, 40, -2.25);
        return { type: 'window', x, y, w: 30, d: 4.5, rot: f.rot };
      },
      seen = side('a', true);
    expect(outsideFace(P, window(seen))).toMatchObject({ key: seen.key });
    /* one that was put in from the outside looks out of the same room */
    expect(outsideFace(P, window(side('a', false)))).toMatchObject({ key: seen.key });
    /* a wall in the middle of a room has a floor on both sides */
    const Q = withWalls(inner('m', 50, 50, 120, 50)),
      m = faces(Q).find((f) => f.wall);
    expect(outsideFace(Q, window(m))).toBeNull();
    /* the walls of the room itself */
    const s = faces(Q)[0];
    expect(outsideFace(Q, window(s))).toMatchObject({ key: s.key });
  });
  it('closes a second room', () => {
    const F = wallFloors(
      withWalls(
        inner('a', 300, 0, 400, 0),
        inner('b', 400, 0, 400, 90),
        inner('c', 400, 90, 300, 90),
        inner('d', 300, 90, 300, 0),
      ),
    );
    expect(F).toHaveLength(1);
    expect(F[0].some((q) => q.open)).toBe(false);
    expect(floorArea({ pts: F[0] })).toBe(9000);
  });
  it('gives rooms that share a wall a floor each', () => {
    const W = [
        inner('a', 300, 0, 400, 0),
        inner('b', 400, 0, 400, 90),
        inner('c', 400, 90, 300, 90),
        inner('d', 300, 90, 300, 0),
      ],
      areas = (...more) =>
        wallFloors(withWalls(...W, ...more))
          .map((p) => floorArea({ pts: p }))
          .sort((a, b) => a - b);
    /* the second room is deeper than the wall they share, or as deep, or open at the front */
    expect(
      areas(
        inner('e', 400, 0, 500, 0),
        inner('f', 500, 0, 500, 120),
        inner('g', 500, 120, 400, 120),
        inner('h', 400, 120, 400, 90),
      ),
    ).toEqual([9000, 12000]);
    expect(
      areas(inner('e', 400, 0, 500, 0), inner('f', 500, 0, 500, 90), inner('g', 500, 90, 400, 90)),
    ).toEqual([9000, 9000]);
    expect(areas(inner('e', 400, 0, 520, 0), inner('f', 520, 0, 520, 90))).toEqual([9000, 10800]);
  });
  it('keeps the floor of open walls when a closed room is added to them', () => {
    const open = [
        inner('a', 300, 0, 400, 0),
        inner('b', 400, 0, 400, 90),
        inner('c', 400, 90, 300, 90),
      ],
      closed = [
        inner('d', 400, 0, 460, 0),
        inner('e', 460, 0, 460, 90),
        inner('f', 460, 90, 400, 90),
      ],
      areas = (W) =>
        wallFloors(withWalls(...W))
          .map((p) => floorArea({ pts: p }))
          .sort((a, b) => a - b);
    expect(areas([...open, ...closed])).toEqual([5400, 9000]);
    expect(areas([...closed, ...open].reverse())).toEqual([5400, 9000]);
    /* an L that shares its short wall */
    expect(areas([open[0], open[1], ...closed])).toEqual([5400, 9000]);
    /* a wall at the corner of a closed room makes an L with the side of that room */
    expect(areas([open[1], ...closed, inner('g', 460, 0, 600, 0)])).toEqual([5400, 140 * 90]);
  });
  it('puts the floor on the side of the cabinets', () => {
    const P = {
      ...withWalls(inner('a', 300, 0, 400, 0)),
      items: [cab({ x: 350, y: -14, rot: 180 })],
    };
    expect(wallFloors(P)[0].some((q) => q.y < -100)).toBe(true);
  });
});

describe('the room that walls make by themselves', () => {
  const w = (id, ax, ay, bx, by) => ({ id, ax, ay, bx, by, t: 4.5, h: null }),
    box = (x, y, a, b, k = '') => [
      w(k + 1, x, y, x + a, y),
      w(k + 2, x + a, y, x + a, y + b),
      w(k + 3, x + a, y + b, x, y + b),
      w(k + 4, x, y + b, x, y),
    ],
    P = (walls, items = []) => ({ room: { w: 144, d: 120, h: 96 }, walls, items });
  it('is the largest one, wherever the old room was', () => {
    const q = G.roomOfWalls(P([...box(10, 10, 100, 90), ...box(300, 0, 200, 100, 'b')]));
    expect(q.every((v) => v.open)).toBe(true);
    expect(G.floorArea({ pts: q })).toBeCloseTo(20000, 6);
    /* also when it stands inside the old room */
    expect(G.floorArea({ pts: G.roomOfWalls(P(box(10, 10, 100, 90))) })).toBeCloseTo(9000, 6);
  });
  it('is not there without walls, or when it would leave a cabinet outside', () => {
    expect(G.roomOfWalls(P([]))).toBeNull();
    const i = { x: 500, y: 500, w: 24, d: 24, rot: 0 };
    expect(G.roomOfWalls(P(box(0, 0, 100, 90), [i]))).toBeNull();
  });
});
