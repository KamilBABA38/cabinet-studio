import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  autoId,
  autoRuns,
  frontOf,
  isAuto,
  isBare,
  overlapOn,
  rowsOf,
  setBare,
  splitRuns,
} from './automolds.js';
import { alongRun, follow, frontEdges, moldingRuns } from './moldings.js';

/* A row of 24" base cabinets a, b, c ... along the back wall; F is a filler of 3" */
const row = (names) => {
  let x = 0;
  return [...names].map((id) => {
    const w = id === 'F' ? 3 : 24,
      i = { id, w, d: 24, h: 34.5, x: x + w / 2, y: 12, z: 0, rot: 0 };
    x += w;
    return i;
  });
};
const runsOf = (items) =>
  moldingRuns(
    items.flatMap((i) => frontEdges(i).map((e) => ({ ...e, z: 0, soft: i.id === 'F', low: 0 }))),
  );
const names = (runs) => runs.map((r) => r.keys.map((k) => frontOf(k)[0]).join(''));
const id = (e) => frontOf(e.key)[0];

describe('the marks on a cabinet', () => {
  it('are one for each kind and front, and leave nothing behind', () => {
    const i = {};
    setBare(i, 'toe', 0, true);
    setBare(i, 'toe', 0, true);
    const copy = { ...i };
    setBare(i, 'crown', 1, true);
    expect(i.bare).toEqual(['toe:0', 'crown:1']);
    expect(copy.bare).toEqual(['toe:0']);
    expect([isBare(i, 'toe', 0), isBare(i, 'toe', 1), isBare({}, 'toe', 0)]).toEqual([
      true,
      false,
      false,
    ]);
    setBare(i, 'toe', 0, false);
    setBare(i, 'crown', 1, false);
    expect(i).toEqual({});
  });
  it('are never on a saved molding', () => {
    expect(isAuto(autoId('toe', ['a:0']))).toBe(true);
    expect([isAuto('k3x9'), isAuto(null), isAuto(undefined)]).toEqual([false, false, false]);
  });
});

describe('where automatic pieces go', () => {
  const all = () => true,
    none = () => false;
  it('along the whole row, with its fillers', () => {
    const r = autoRuns(runsOf(row('aFbF')), all, none);
    expect(names(r)).toEqual(['aFbF']);
    expect(r[0].part).toBeUndefined();
    expect(r[0].len).toBeCloseTo(54);
  });
  it('not at fronts that have one, or from which one was taken off', () => {
    const at = (list) => (e) => list.includes(id(e)),
      runs = runsOf(row('abcd'));
    expect(names(autoRuns(runs, (e) => !at('b')(e), none))).toEqual(['a', 'cd']);
    expect(names(autoRuns(runs, all, at('cd')))).toEqual(['ab']);
    expect(names(autoRuns(runs, all, all))).toEqual([]);
    expect(names(autoRuns(runs, none, none))).toEqual([]);
  });
  it('never along fillers alone', () => {
    const runs = runsOf(row('aFb'));
    expect(names(autoRuns(runs, all, (e) => id(e) !== 'F'))).toEqual([]);
  });
  it('fits exactly on its own fronts', async () => {
    await fc.assert(
      fc.property(fc.array(fc.boolean(), { minLength: 1, maxLength: 8 }), (take) => {
        const items = row('abcdefgh'.slice(0, take.length)),
          wants = (e) => take[items.findIndex((i) => i.id === id(e))],
          got = autoRuns(runsOf(items), wants, none);
        expect(got.reduce((s, r) => s + r.len, 0)).toBeCloseTo(24 * take.filter(Boolean).length);
        expect(names(got).join('')).toBe(
          items
            .filter((_, k) => take[k])
            .map((i) => i.id)
            .join(''),
        );
        for (const r of got) {
          const at = alongRun('TK8', r);
          expect(at.w).toBeCloseTo(24 * r.keys.length);
          expect(at.x - at.w / 2).toBeCloseTo(24 * 'abcdefgh'.indexOf(id(r.edges[0])));
        }
      }),
    );
  });
  it('keeps the corners of the row only at its own ends', () => {
    const [run] = runsOf(row('abc')),
      cut = splitRuns([{ ...run, tl: 90, tr: 90, jl: true, jr: true }], (e) => id(e) !== 'b');
    expect(cut.map((r) => [r.tl, r.tr])).toEqual([
      [90, 0],
      [0, 0],
      [0, 90],
    ]);
  });
});

describe('a piece on a part of its row', () => {
  const place = (code, r) => ({ ...alongRun(code, r), part: r.part }),
    after = (items, molds) =>
      follow(
        molds,
        () => rowsOf(runsOf(items), molds),
        place,
        (m) => ({ ...m, id: m.id + '2' }),
      );
  it('stays there, and a new one beside it too', () => {
    const items = row('abcd'),
      [, d] = autoRuns(
        runsOf(items),
        (e) => !'bc'.includes(id(e)),
        () => false,
      ),
      m = { id: 'm', type: 'molding', code: 'TK8', ...place('TK8', d) };
    expect(after(items, [m])[0]).toMatchObject({ on: ['d:0'], w: 24, part: true });
    expect(names(rowsOf(runsOf(items), [m]))).toEqual(['abc', 'd']);
    const n = {
      id: 'n',
      type: 'molding',
      code: 'TK8',
      ...place('TK8', rowsOf(runsOf(items), [m])[0]),
    };
    expect(after(items, [m, n]).map((q) => q.w)).toEqual([24, 72]);
    /* alone it is the whole row again, and then it grows with it */
    const alone = after(items.slice(3), [m]);
    expect(alone[0].part).toBeUndefined();
  });
  it('a whole row grows as before', () => {
    const items = row('abc'),
      m = { id: 'm', type: 'molding', code: 'TK8', ...place('TK8', runsOf(items.slice(0, 2))[0]) };
    expect(after(items, [m])[0].w).toBeCloseTo(72);
  });
});

it('knows how much of a front is behind a piece', () => {
  const [a, b] = runsOf(row('ab'))[0].edges,
    m = { x: 16, y: 20.6, w: 32, rot: 0 };
  expect(overlapOn(m, a)).toBeCloseTo(24);
  expect(overlapOn(m, b)).toBeCloseTo(8);
  expect(overlapOn({ ...m, rot: 90 }, a)).toBe(0);
  expect(overlapOn({ ...m, y: 60 }, a)).toBe(0);
  expect(overlapOn({ ...m, x: 200 }, a)).toBe(0);
});
