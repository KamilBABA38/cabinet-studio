import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MOLDS,
  accessoryBoxes,
  alongRun,
  covers,
  cutTo,
  follow,
  frontEdges,
  holds,
  moldLength,
  moldingRuns,
  nearestRun,
  pieces,
  outward,
  profile,
  section,
  pullAround,
  pullEnd,
  sameSpot,
  sweep,
  pullTall,
  renew,
  standing,
  tallTo,
  uprightAt,
  uprightPlaces,
} from './moldings.js';
import { toWorld } from './geometry.js';

let n = 0;
const cab = (o = {}) => ({
  id: 'c' + n++,
  type: 'wall',
  w: 30,
  h: 30,
  d: 12,
  x: 0,
  y: 0,
  rot: 0,
  z: 54,
  ...o,
});
const edges = (...c) =>
  c.flatMap(([i, corner, leg]) =>
    frontEdges(i, corner, leg).map((e) => ({ ...e, z: i.z + i.h, foot: i.z, top: i.z + i.h })),
  );
/* 24" diagonal corner cabinet with a 30" cabinet on each side */
const corner = () => {
  const c = cab({ type: 'wallcorner', w: 24, d: 24, x: 12, y: 12 }),
    a = cab({ x: 39, y: 6 }),
    b = cab({ x: 6, y: 39, rot: 270 });
  return { c, a, b, E: edges([c, 'D', 12], [a], [b]) };
};

describe('moldings along cabinets', () => {
  it('take the length of a whole row, at any angle', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 9, max: 48 }), { minLength: 1, maxLength: 6 }),
        fc.integer({ min: 0, max: 359 }),
        (widths, rot) => {
          const o = { x: 20, y: 30, rot };
          let s = 0;
          const list = widths.map((w) => {
              const [x, y] = toWorld(o, s + w / 2, 0);
              s += w;
              return cab({ w, x, y, rot });
            }),
            /* the order in which they were placed does not matter */
            runs = moldingRuns(edges(...list.reverse().map((c) => [c])));
          expect(runs).toHaveLength(1);
          const m = alongRun('CM', runs[0], { blocked: () => false });
          expect(m.w).toBeCloseTo(s, 6);
          expect(m.rl).toBe(12);
          expect(moldLength({ code: 'CM', ...m })).toBeCloseTo(s + 24, 6);
          /* its back is on the front of the cabinets */
          const [x, y] = toWorld(m, 0, -m.d / 2),
            [X, Y] = toWorld(o, s / 2, 6);
          expect(Math.hypot(x - X, y - Y)).toBeLessThan(1e-6);
        },
      ),
    );
  });
  it('meet in a mitre around a diagonal corner cabinet', () => {
    const runs = moldingRuns(corner().E),
      M = runs.map((r) => ({ code: 'CM', ...alongRun('CM', r) }));
    expect(runs).toHaveLength(3);
    const diag = M.find((m) => m.rot === 315);
    expect([diag.tl, diag.tr]).toEqual([45, 45]);
    for (const o of [0, 1, 2.5]) {
      const ends = (m) => sweep(m, o).map((p) => toWorld(m, ...p)),
        [a, b] = ends(diag),
        others = M.filter((m) => m !== diag).flatMap(ends),
        near = (p) => others.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6);
      expect(near(a) && near(b)).toBe(true);
    }
  });
  it('make a toe kick longer in an inside corner, where it stands back', () => {
    const c = cab({ type: 'corner', w: 36, d: 36, x: 18, y: 18, z: 0, h: 34.5 }),
      runs = moldingRuns(edges([c, 'L', 24]));
    expect(runs.map((r) => r.len)).toEqual([12, 12]);
    expect(runs.map((r) => alongRun('TK8', r).w)).toEqual([15.5, 15.5]);
  });
  it('do not run on over a gap or at another height', () => {
    expect(moldingRuns(edges([cab()], [cab({ x: 31 })]))).toHaveLength(2);
    expect(moldingRuns(edges([cab()], [cab({ x: 30, h: 36 })]))).toHaveLength(2);
  });
  it('need a cabinet: fillers alone get none, between cabinets they are covered', () => {
    const soft = edges([cab({ x: 16.5, w: 3 })]).map((e) => ({ ...e, soft: true }));
    expect(moldingRuns(soft)).toHaveLength(0);
    const r = moldingRuns([...soft, ...edges([cab()], [cab({ x: 33 })])]);
    expect(r.map((q) => q.len)).toEqual([63]);
  });
  it('start again where the door style changes, and fillers go along', () => {
    const inStyle = (style, ...c) => edges(...c).map((e) => ({ ...e, style })),
      a = cab(),
      b = cab({ x: 33 }),
      filler = inStyle('SW', [cab({ x: 16.5, w: 3 })]).map((e) => ({ ...e, soft: true })),
      runs = moldingRuns([...filler, ...inStyle('SW', [a]), ...inStyle('SE', [b])]);
    expect(runs.map((r) => r.len).sort()).toEqual([30, 33]);
    expect(new Set(runs.map((r) => r.row)).size).toBe(1);
    /* no return and no mitre at the joint */
    const parts = runs.map((r) => alongRun('CM', r, { blocked: () => false }));
    expect(parts.map((m) => [m.rl, m.rr].filter((v) => v).length)).toEqual([1, 1]);
    expect(parts.reduce((s, m) => s + m.w, 0)).toBeCloseTo(63, 6);
  });
  it('become one piece per style, and one again when the styles are the same', () => {
    const list = [cab(), cab({ x: 30 }), cab({ x: 60 })],
      styles = ['SW', 'SW', 'SW'],
      find = () =>
        moldingRuns(list.flatMap((c, k) => edges([c]).map((e) => ({ ...e, style: styles[k] })))),
      place = (code, r) => alongRun(code, r),
      go = (items) => follow(items, find, place, (m) => ({ ...m, id: 'm' + n++ })),
      crown = { id: 'm', type: 'molding', code: 'CM', ...place('CM', find()[0]) },
      widths = (items) => items.map((m) => m.w).sort((p, q) => p - q);
    expect(widths(go([{ ...crown }]))).toEqual([90]);
    styles[1] = 'SE';
    const three = go([{ ...crown }]);
    expect(widths(three)).toEqual([30, 30, 30]);
    expect(new Set(three.map((m) => m.id)).size).toBe(3);
    expect(widths(go(three))).toEqual([30, 30, 30]);
    /* a part that was removed does not come back */
    expect(go(three.slice(0, 2))).toHaveLength(2);
    styles[1] = 'SW';
    expect(widths(go(three))).toEqual([90]);
  });
  it('turn the corner only where the side is open to view', () => {
    const [r] = moldingRuns(edges([cab()])),
      m = alongRun('CM', r, { blocked: (x, y) => x < 0 || y < 0 });
    expect([m.rl, m.rr]).toEqual([0, 6]);
  });
  it('stay under the ceiling', () => {
    const [r] = moldingRuns(edges([cab({ z: 66 })]));
    expect(alongRun('CM', r, { ceiling: 96 }).z).toBe(96 - MOLDS.CM.h);
  });
  it('find the row under the pointer', () => {
    const R = moldingRuns(edges([cab()], [cab({ x: 100 })]));
    expect(nearestRun(R, 95, 8)).toBe(R.find((r) => r.a[0] === 85));
    expect(nearestRun(R, 50, 60)).toBeNull();
  });
  it('follow their cabinets and go away with them', () => {
    const a = cab(),
      b = cab({ x: 30 }),
      find = (list) => () => moldingRuns(edges(...list.map((c) => [c]))),
      place = (code, r) => alongRun(code, r),
      m = { type: 'molding', code: 'CM', ...alongRun('CM', find([a, b])()[0]) };
    expect(m.w).toBe(60);
    b.w = 36;
    b.x = 33;
    expect(follow([a, b, m], find([a, b]), place)).toHaveLength(3);
    expect(m.w).toBe(66);
    expect(follow([a, m], find([a]), place)[1].w).toBe(30);
    expect(follow([m], find([]), place)).toHaveLength(0);
    /* one that was set by hand stays */
    delete m.on;
    expect(follow([m], find([]), place)).toHaveLength(1);
  });
  it('move only the end that is dragged, at any angle', async () => {
    const lengths = fc.integer({ min: 6, max: 200 });
    await fc.assert(
      fc.property(
        lengths,
        fc.integer({ min: 0, max: 359 }),
        fc.constantFrom('l', 'r'),
        fc.integer({ min: -200, max: 200 }),
        (w, rot, end, by) => {
          const full = { w, h: 4, d: 2, x: 30, y: 40, rot, tl: 45, tr: 45, rl: 0, rr: 0 },
            s = end === 'l' ? -1 : 1,
            m = cutTo(full, pullEnd(full, undefined, end, s * (w / 2 + by))),
            ends = (i) => [toWorld(i, (-s * i.w) / 2, 0), toWorld(i, (s * i.w) / 2, 0)],
            [still, moved] = ends(m);
          expect(m.w).toBeCloseTo(Math.max(3, w + by), 6);
          expect(Math.hypot(still[0] - ends(full)[0][0], still[1] - ends(full)[0][1])).toBeLessThan(
            1e-6,
          );
          const at = toWorld(full, s * (Math.max(3, w + by) - w / 2), 0);
          expect(Math.hypot(moved[0] - at[0], moved[1] - at[1])).toBeLessThan(1e-6);
          /* the other end still meets the next molding */
          expect(end === 'l' ? m.tr : m.tl).toBe(45);
        },
      ),
    );
  });
  it('end straight where they are dragged, and go around the cabinet again when put back', () => {
    const [r] = moldingRuns(edges([cab()])),
      full = alongRun('CM', r, { blocked: () => false });
    expect([full.rl, full.rr]).toEqual([12, 12]);
    const cut = pullEnd(full, undefined, 'r', 5),
      m = cutTo(full, cut);
    expect([m.w, m.rl, m.rr]).toEqual([20, 12, 0]);
    expect(pullEnd(full, cut, 'r', full.w / 2)).toBeUndefined();
    expect(cutTo(full, undefined)).toEqual(full);
  });
  it('can be shorter or longer around an end than the cabinet', () => {
    const [r] = moldingRuns(edges([cab()])),
      full = alongRun('CM', r, { blocked: () => false }),
      cut = pullAround(full, undefined, 'l', 4);
    expect(cutTo(full, cut)).toMatchObject({ w: 30, rl: 4, rr: 12 });
    expect(cutTo(full, pullAround(full, undefined, 'l', -5)).rl).toBe(0);
    expect(cutTo(full, pullAround(full, cut, 'l', 20))).toMatchObject({ rl: 20, rr: 12 });
    expect(pullAround(full, cut, 'l', 12)).toBeUndefined();
    /* nothing goes around an end where something else stands */
    expect(cutTo({ ...full, rl: 0 }, { rl: 20 }).rl).toBe(0);
  });
  it('keep what was dragged when their cabinets move or change', () => {
    const a = cab(),
      b = cab({ x: 30 }),
      find = () => moldingRuns(edges([a], [b])),
      place = (code, r) => alongRun(code, r),
      full = alongRun('CM', find()[0]),
      m = { type: 'molding', code: 'CM', ...cutTo(full, pullEnd(full, undefined, 'r', 20)) };
    expect(m.w).toBe(50);
    a.x += 10;
    b.x += 10;
    b.w = 36;
    b.x += 3;
    follow([a, b, m], find, place);
    expect([m.w, m.x]).toEqual([56, 23]);
    /* cabinets that became too short for it get the whole molding, until they are longer again */
    a.w = b.w = 5;
    b.x = a.x + 5;
    follow([a, b, m], find, place);
    expect(m.w).toBe(10);
    a.w = b.w = 30;
    b.x = a.x + 30;
    follow([a, b, m], find, place);
    expect(m.w).toBe(50);
  });
  it('keep each dragged end on the right piece when the door style changes', () => {
    const list = [cab(), cab({ x: 30 }), cab({ x: 60 })],
      styles = ['SW', 'SW', 'SW'],
      find = () =>
        moldingRuns(list.flatMap((c, k) => edges([c]).map((e) => ({ ...e, style: styles[k] })))),
      place = (code, r) => alongRun(code, r),
      full = place('CM', find()[0]),
      cut = pullEnd(full, pullEnd(full, undefined, 'l', -40), 'r', 38),
      m = { id: 'm', type: 'molding', code: 'CM', ...cutTo(full, cut) };
    expect(m.w).toBe(78);
    styles[1] = 'SE';
    const three = follow([m], find, place, (q) => ({ ...q, id: 'm' + n++ }));
    expect(three.toSorted((p, q) => p.x - q.x).map((q) => q.w)).toEqual([25, 30, 23]);
  });
  it('keep the automatic molding away from the part that was cut off', () => {
    const a = cab(),
      b = cab({ x: 30 }),
      full = alongRun('CM', moldingRuns(edges([a], [b]))[0]),
      m = { code: 'CM', ...cutTo(full, pullEnd(full, undefined, 'r', 0)) };
    expect(m.w).toBe(30);
    expect(covers(m, frontEdges(b), 'crown')).toBe(true);
  });
  it('know what they cover', () => {
    const a = cab(),
      far = cab({ x: 80 }),
      m = { code: 'CM', ...alongRun('CM', moldingRuns(edges([a]))[0]) };
    expect(covers(m, frontEdges(a), 'crown')).toBe(true);
    expect(covers(m, frontEdges(a), 'toe')).toBe(false);
    expect(covers(m, frontEdges(far), 'crown')).toBe(false);
    expect(sameSpot(m, { ...m, code: 'CM4R' })).toBe(true);
    expect(sameSpot(m, { ...m, x: 40 })).toBe(false);
  });
  it('stand upright on joints, ends and in corners', () => {
    const R = moldingRuns(edges([cab()], [cab({ x: 30 })]));
    expect(uprightAt('BM8', R, 16, 9)).toMatchObject({ x: 15, y: 6.1875, h: 30, z: 54 });
    expect(uprightAt('SM8', R, 16, 9)).toBeNull();
    expect(uprightAt('SM8', R, 44, 9)).toMatchObject({ x: 44.625, y: 6.125 });
    expect(uprightAt('ICM8', R, 16, 9)).toBeNull();
    expect(uprightAt('ICM8', moldingRuns(corner().E), 24, 13)).not.toBeNull();
  });
  /* A room whose back wall is at y = 0 and left wall at x = 0; nothing else stands there */
  const room = { taken: (x, y) => x < 0 || y < 0, wall: (x, y) => x < 0 || y < 0 },
    auto = (code, R, o = room) => uprightPlaces(code, R, o).filter((q) => q.auto);
  it('go where cabinets end: scribe at walls, outside corners at open ends', () => {
    const R = moldingRuns(edges([cab({ x: 15, y: 6 })], [cab({ x: 45, y: 6 })])),
      scribe = auto('SM8', R);
    /* at the wall on the left, and along the wall behind the open side on the right */
    expect(scribe.map((q) => q.side)).toEqual(['a', 'bs']);
    expect(scribe[1]).toMatchObject({ y: 0.375, rot: 270, h: 30, z: 54 });
    expect(scribe[1].x).toBeCloseTo(60.125, 9);
    expect(auto('OCM8', R).map((q) => q.side)).toEqual(['b']);
    expect(auto('BM8', R)).toHaveLength(0);
  });
  it('put one batten on each end of cabinets that stand back to back', () => {
    const R = moldingRuns(edges([cab({ x: 60, y: 60 })], [cab({ x: 60, y: 48, rot: 180 })])),
      seams = auto('BM8', R);
    expect(seams.map((q) => q.x).sort((a, b) => a - b)).toEqual([44.8125, 75.1875]);
    for (const q of seams) expect(q.y).toBeCloseTo(54, 9);
  });
  it('follow the cabinet they stand on, with the length the user gave them', () => {
    const a = cab({ x: 60, y: 6 }),
      at = (m) => {
        const q = uprightPlaces('OCM8', moldingRuns(edges([a])), room).find(
          (q) => q.side === m.side && q.on[0] === m.on[0],
        );
        return q ? standing(q) : null;
      },
      m = { type: 'molding', code: 'OCM8', ...standing(auto('OCM8', moldingRuns(edges([a])))[0]) },
      x = m.x;
    m.cut = pullTall(at(m), m.z - 4, m.h + 10);
    expect(m.cut).toEqual({ t: 6, b: 4 });
    a.x += 20;
    expect(follow([a, m], () => [], null, null, at)).toHaveLength(2);
    expect(m).toMatchObject({ x: x + 20, z: 50, h: 40 });
    expect(tallTo(at(m), undefined)).toMatchObject({ z: 54, h: 30 });
    expect(
      follow(
        [m],
        () => [],
        null,
        null,
        () => null,
      ),
    ).toHaveLength(0);
  });
  it('have a closed profile of their real size', () => {
    for (const [code, m] of Object.entries(MOLDS)) {
      const w = m.up ? 30 : m.h,
        p = profile(code, w, m.d);
      expect(Math.max(...p.map((q) => q[0]))).toBeCloseTo(m.d, 9);
      expect(Math.max(...p.map((q) => q[1]))).toBeCloseTo(w, 9);
    }
  });
  it('lay the light rail flat under the frame, with its edge in front of it', () => {
    const [r] = moldingRuns(edges([cab({ z: 24, h: 30 })])),
      at = alongRun('LRM8', r, { blocked: () => false }),
      wide = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
    expect([at.h, at.d]).toEqual([0.8125, 2]);
    /* it hangs 11/16" down, stands out 0.66" on all three sides, and ends at the wall */
    expect(at.z).toBeCloseTo(54 - 0.6875, 9);
    expect(at.y + at.d / 2 - r.a[1]).toBeCloseTo(0.66, 9);
    expect(sweep(at, 2).map((q) => q[0])[0]).toBeCloseTo(-wide / 2 - 0.66, 9);
    expect(at.y + sweep(at, 2)[0][1]).toBeCloseTo(r.a[1] - r.dl, 9);
    expect(moldLength({ code: 'LRM8', ...at })).toBeCloseTo(wide + 2 * r.dl, 9);
  });
  it('get their real sizes in an older design', () => {
    const [r] = moldingRuns(edges([cab({ z: 24, h: 30 })])),
      now = { type: 'molding', code: 'LRM8', ...alongRun('LRM8', r, { blocked: () => false }) },
      old = { ...now, w: r.len, h: 2, d: 0.8125, x: (r.a[0] + r.b[0]) / 2, y: r.a[1] - 0.40625 };
    Object.assign(old, { z: 52, rl: r.dl, rr: r.dr });
    const crown = { type: 'molding', code: 'CM', h: 3.75, d: 2.5, z: 84 },
      own = { type: 'molding', code: 'CM', h: 5, d: 2.5 };
    renew([old, crown, own]);
    for (const k of ['w', 'h', 'd', 'x', 'y', 'z', 'rl', 'rr'])
      expect(old[k]).toBeCloseTo(now[k], 9);
    expect(crown).toMatchObject({ h: MOLDS.CM.h, d: MOLDS.CM.d, z: 84 });
    expect(own.h).toBe(5);
    const again = structuredClone(old);
    renew([again]);
    expect(again).toEqual(old);
  });
  it('have crowns that are the leaning boards of the catalog', () => {
    for (const [code, wide] of [
      ['CM', 3.75],
      ['CM4R', 4.75],
    ]) {
      const { h, d } = MOLDS[code],
        p = profile(code, h, d);
      expect(Math.abs(Math.hypot(h, d) - wide)).toBeLessThan(0.06);
      /* the top edge is the furthest out, and nothing is behind the wall or above the ceiling */
      expect(p.at(-2)[0]).toBeCloseTo(d, 9);
      expect(p.at(-2)[1]).toBeCloseTo(h, 9);
      for (const [x, y] of p) expect(Math.min(x, y, h - y)).toBeGreaterThan(-1e-9);
    }
  });
  it('stand upright in their real size, a corner piece as an L that opens to its side', () => {
    for (const [code, m] of Object.entries(MOLDS))
      if (m.up)
        for (const side of ['a', 'b']) {
          const p = section(code, m.w, m.d, side);
          for (const [k, size] of [m.w, m.d].entries()) {
            const v = p.map((q) => q[k]);
            expect(Math.max(...v)).toBeCloseTo(size / 2, 6);
            expect(Math.min(...v)).toBeCloseTo(-size / 2, 6);
          }
        }
    const thick = (side) =>
      section('OCM8', 0.75, 0.75, side)
        .filter((q) => q[1] < -0.2)
        .map((q) => Math.sign(q[0]));
    expect(new Set(thick('b'))).toEqual(new Set([1]));
    expect(new Set(thick('as'))).toEqual(new Set([-1]));
  });
  it('face outwards, and curves are smooth', () => {
    const square = [
      [0, 0],
      [2, 0],
      [2, 1],
      [0, 1],
    ];
    for (const p of [square, [...square].reverse()])
      for (const [k, [a, b]] of outward(p).entries()) {
        const q = p[(k + 1) % 4],
          m = [(p[k][0] + q[0]) / 2 - 1, (p[k][1] + q[1]) / 2 - 0.5];
        expect(a).toEqual(b);
        expect(a[0] * m[0] + a[1] * m[1]).toBeGreaterThan(0);
      }
    const cove = profile('CM', MOLDS.CM.h, MOLDS.CM.d),
      way = outward(cove);
    /* in the middle of the cove the end of a strip faces the same way as the start of the next */
    for (let k = 12; k < 20; k++)
      for (const c of [0, 1]) expect(way[k][1][c]).toBeCloseTo(way[k + 1][0][c], 9);
  });
  it('are ordered in 8 ft pieces with 10% for cuts', () => {
    expect([1, 7.2, 7.3, 14.5, 14.6].map(pieces)).toEqual([1, 1, 2, 2, 3]);
  });
});

describe('accessories in cabinets', () => {
  it('fit only the cabinets they are made for', () => {
    const b = (type, w) => ({ type, w });
    expect(holds(b('base', 18), 'ROT18')).toBe(true);
    expect(holds(b('base', 15), 'ROT18')).toBe(false);
    expect(holds(b('base', 24), 'ROT18')).toBe(false);
    expect(holds(b('drawerbase', 18), 'ROT18')).toBe(false);
    expect(holds(b('basefull', 18), 'TCO18-2')).toBe(true);
    expect(holds(b('wall', 30), 'GR30')).toBe(true);
    expect(holds(b('wall', 30), 'TUK')).toBe(false);
  });
  it('stay inside the cabinet, trays one above the other', () => {
    const i = { type: 'base', w: 18, h: 34.5, d: 24, acc: [{ code: 'ROT18', q: 3 }] },
      a = accessoryBoxes(i, () => ({ w: 13.875, h: 3.375, d: 21 }));
    expect(a).toHaveLength(3);
    a.forEach((q, k) => {
      expect(q.y).toBeGreaterThan(4.5);
      expect(q.y + q.h).toBeLessThan(k < 2 ? a[k + 1].y : 27.75);
    });
  });
  it('hang a glass rack under a wall cabinet', () => {
    const i = { type: 'wall', w: 30, h: 30, d: 12, acc: [{ code: 'GR30', q: 1 }] };
    expect(accessoryBoxes(i, () => ({ w: 30, h: 1.875, d: 12 }))[0].y).toBe(-1.875);
  });
});
