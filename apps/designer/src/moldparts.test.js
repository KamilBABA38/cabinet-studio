import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { rowsOf } from './automolds.js';
import { toWorld } from './geometry.js';
import {
  addPoint,
  anchorAt,
  bendAt,
  carry,
  followPieces,
  isPiece,
  legAt,
  legsOf,
  lineFrom,
  meet,
  moldEnds,
  rename,
  snapTo,
  takeLeg,
  turned,
  whole as restored,
} from './moldparts.js';
import { mirrored } from './mirror.js';
import { alongRun, follow, frontEdges, moldLength, moldingRuns } from './moldings.js';

/* Base cabinets a, b, c ... in a row, each as wide as its number, with both ends open to view */
const row = (widths, x0 = 0) => {
  let x = x0;
  return Object.entries(widths).map(([id, w]) => {
    const i = { id, w, d: 24, h: 34.5, x: x + w / 2, y: 12, z: 0, rot: 0 };
    x += w;
    return i;
  });
};
const runs = (cabs) =>
  moldingRuns(
    cabs.flatMap((i) => frontEdges(i).map((e) => ({ ...e, z: 0, soft: i.id === 'F', low: 0 }))),
  );
const open = { blocked: () => false };
const place = (code, r) => ({ ...alongRun(code, r, open), part: r.part });
let n = 0;
const copy = (m) => ({ ...m, id: 'n' + n++ });
/* What commit() does with the moldings after a change of the cabinets */
const after = (cabs, molds) => {
  const find = () => rowsOf(runs(cabs), molds),
    done = new Set(),
    a = followPieces(molds, find, place, copy, done);
  return meet(follow(a, find, place, copy, undefined, done));
};
const whole = (cabs, code = 'FBM8') => ({
  id: 'm',
  type: 'molding',
  src: 'mold',
  code,
  ...place(code, runs(cabs)[0]),
});
/* From the left end to the right end of each piece along the front, rounded */
const spans = (molds) =>
  molds
    .filter((m) => m.rot === 0)
    .map((m) => [m.x - m.w / 2, m.x + m.w / 2].map((v) => Math.round(v * 1000) / 1000))
    .sort((p, q) => p[0] - q[0]);
const total = (molds) => molds.reduce((s, m) => s + moldLength(m), 0);
const point = (cabs, m, leg, s, molds = [m]) =>
  after(
    cabs,
    molds.flatMap((q) =>
      q === m
        ? addPoint(
            m,
            leg,
            s,
            runs(cabs).find((r) => r.keys.includes(m.on[0])),
            copy,
          )
        : [q],
    ),
  );

describe('the parts of a molding', () => {
  const cabs = row({ a: 30, b: 36 }),
    m = whole(cabs);
  it('are its front and what goes around its ends', () => {
    expect(legsOf(m)).toEqual(['f', 'l', 'r']);
    expect(legsOf({ ...m, rl: 0 })).toEqual(['f', 'r']);
  });
  it('are found under the pointer', () => {
    /* y = 24 is the line of the fronts */
    const at = (x, y) => legAt(m, x - m.x, y - m.y);
    expect(at(20, 24.3)).toMatchObject({ leg: 'f' });
    expect(at(20, 24.3).s).toBeCloseTo(20 - 33);
    expect(at(-0.4, 14)).toMatchObject({ leg: 'l' });
    expect(at(-0.4, 14).s).toBeCloseTo(10);
    expect(at(66.4, 4)).toMatchObject({ leg: 'r' });
    expect(at(66.4, 4).s).toBeCloseTo(20);
    expect(at(66.2, 24.6).leg).toBe('f');
  });
  it('of an upright one or a straight one are only the piece itself', () => {
    expect(legsOf({ code: 'SM8', rl: 0, rr: 0 })).toEqual(['f']);
  });
});

describe('taking one part off', () => {
  const cabs = row({ a: 30, b: 36 }),
    m = whole(cabs);
  it('leaves the front and the other side, also after the cabinets change', () => {
    const [left] = after(cabs, takeLeg({ ...m }, 'l', copy));
    expect([left.id, left.rl, left.rr, left.w]).toEqual(['m', 0, 24, 66]);
    cabs[1].w = 40;
    cabs[1].x += 2;
    const [again, ...none] = after(cabs, [left]);
    expect([again.rl, again.rr, again.w, none.length]).toEqual([0, 24, 70, 0]);
    cabs[1].w = 36;
    cabs[1].x -= 2;
  });
  it('leaves both sides when the front goes', () => {
    const sides = after(cabs, takeLeg({ ...m }, 'f', copy));
    expect(sides.map((q) => q.side).sort()).toEqual(['as', 'bs']);
    expect(total(sides)).toBeCloseTo(48);
    /* they lie where they were: the left one 0.75" outside of the left end, along the whole depth */
    const l = sides.find((q) => q.side === 'as'),
      r = sides.find((q) => q.side === 'bs');
    expect([l.x, l.y, l.rot]).toEqual([-0.375, 12, 90]);
    expect([r.x, r.y, r.rot]).toEqual([66.375, 12, 270]);
    expect(after(cabs, sides)).toHaveLength(2);
    /* and move with their cabinets */
    for (const c of cabs) c.x += 10;
    after(cabs, sides);
    expect([l.x, r.x]).toEqual([9.625, 76.375]);
    for (const c of cabs) c.x -= 10;
  });
  it('leaves nothing of a straight one', () => {
    expect(takeLeg({ ...m, rl: 0, rr: 0 }, 'f', copy)).toEqual([]);
  });
  it('works on one that follows no cabinets', () => {
    const loose = { ...m };
    delete loose.on;
    const sides = takeLeg(loose, 'f', copy);
    expect(sides.map((q) => [q.x, q.y, q.w, q.rot])).toEqual([
      [-0.375, 12, 24, 90],
      [66.375, 12, 24, 270],
    ]);
    expect(sides.some((q) => q.on || q.side || q.rl || q.rr)).toBe(false);
    expect(takeLeg({ ...loose }, 'r', copy)[0]).toMatchObject({ rl: 24, rr: 0, w: 66 });
  });
});

describe('a point', () => {
  it('makes two pieces that touch and are as long as before', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 12, max: 48 }),
        fc.integer({ min: 12, max: 48 }),
        fc.double({ min: 0.05, max: 0.95, noNaN: true }),
        fc.constantFrom('FBM8', 'CM', 'LRM8', 'TK8', 'QR8'),
        (a, b, f, code) => {
          const cabs = row({ a, b }),
            m = whole(cabs, code),
            s = m.w * (f - 0.5);
          fc.pre(m.w / 2 - Math.abs(s) >= 3);
          const two = point(cabs, m, 'f', s),
            [p, q] = spans(two);
          expect(two).toHaveLength(2);
          expect(p[1]).toBeCloseTo(q[0], 3);
          expect(p[1]).toBeCloseTo(m.x + s, 3);
          expect(total(two)).toBeCloseTo(moldLength(m), 6);
        },
      ),
    );
  });
  it('stays on its cabinet when the row grows, gets shorter or is seen in a mirror', () => {
    const cabs = row({ a: 30, b: 36 }),
      two = point(cabs, whole(cabs), 'f', 30 - 33);
    expect(spans(two)).toEqual([
      [0, 30],
      [30, 66],
    ]);
    expect(two.map((q) => q.on)).toEqual([['a:0'], ['b:0']]);
    /* another cabinet on the left: only the first piece gets longer */
    const more = [...row({ z: 20 }, -20), ...cabs];
    expect(spans(after(more, two))).toEqual([
      [-20, 30],
      [30, 66],
    ]);
    const P = mirrored(
      { room: { w: 200 }, items: [...more, ...two], walls: [], notes: [] },
      () => false,
    );
    const back = P.items.filter((q) => q.type === 'molding'),
      was = spans(back);
    expect(was).toEqual([
      [134, 170],
      [170, 220],
    ]);
    expect(
      spans(
        after(
          P.items.filter((q) => q.type !== 'molding'),
          back,
        ),
      ),
    ).toEqual(was);
  });
  it('can be inside a cabinet, and moves with its size', () => {
    const cabs = row({ a: 40 }),
      two = point(cabs, whole(cabs), 'f', -10);
    expect(spans(two)).toEqual([
      [0, 10],
      [10, 40],
    ]);
    cabs[0].w = 80;
    cabs[0].x = 40;
    expect(spans(after(cabs, two))).toEqual([
      [0, 20],
      [20, 80],
    ]);
  });
  it('can be on a side, or at the corner', () => {
    const cabs = row({ a: 40 }),
      m = whole(cabs),
      two = point(cabs, { ...m }, 'r', 10);
    expect(two).toHaveLength(2);
    expect(two[0]).toMatchObject({ rr: 10, rl: 24, w: 40 });
    expect(two[1]).toMatchObject({ side: 'bs', w: 14, x: 40.375, y: 7 });
    expect(total(two)).toBeCloseTo(total([m]));
    /* at the corner both ends are cut at an angle */
    const at = point(cabs, { ...m }, 'r', 0);
    expect(at[0]).toMatchObject({ rr: 0, tr: -90 });
    expect(at[1]).toMatchObject({ side: 'bs', w: 24, tl: -90 });
    /* and again on the piece at the side */
    const three = point(cabs, two[1], 'f', 0, two);
    expect(three).toHaveLength(3);
    expect(total(three)).toBeCloseTo(total([m]));
  });
  it('can be put on each piece again, and what goes between two points stays away', () => {
    const cabs = row({ a: 30, b: 36, c: 24 }),
      two = point(cabs, whole(cabs), 'f', 30 - 45),
      right = two.find((q) => q.on.includes('c:0')),
      three = point(cabs, right, 'f', 66 - right.x, two);
    expect(spans(three)).toEqual([
      [0, 30],
      [30, 66],
      [66, 90],
    ]);
    const ends = after(
      cabs,
      three.filter((q) => !q.on.includes('b:0')),
    );
    expect(spans(ends)).toEqual([
      [0, 30],
      [66, 90],
    ]);
    /* the cabinet in the middle goes, and the others come together */
    const [a, , c] = cabs;
    after([a, c], ends);
    c.x -= 36;
    after([a, c], ends);
    expect(spans(ends)).toEqual([
      [0, 30],
      [30, 54],
    ]);
    /* a new cabinet between them gets nothing by itself */
    c.x += 20;
    const b2 = { ...a, id: 'n', w: 20, x: 40 };
    expect(spans(after([a, b2, c], ends))).toEqual([
      [0, 30],
      [50, 74],
    ]);
  });
  it('does not join two rows into one piece over what was taken away', () => {
    const left = row({ a: 30, b: 30 }),
      [p] = point(left, whole(left), 'f', 0),
      right = row({ c: 30 }, 60),
      q = { ...whole(right), id: 'q' };
    expect(spans(after([...left, ...right], [p, q]))).toEqual([
      [0, 30],
      [60, 90],
    ]);
    /* later the first piece is taken off too */
    expect(spans(after([...left, ...right], [q]))).toEqual([[60, 90]]);
  });
  it('keeps the ends that the user dragged', () => {
    const cabs = row({ a: 30, b: 30 }),
      m = after(cabs, [{ ...whole(cabs), cut: { r: -6 } }])[0],
      two = point(cabs, m, 'f', 30 - m.x);
    expect(spans(two)).toEqual([
      [0, 30],
      [30, 54],
    ]);
  });
  it('works on one that follows no cabinets', () => {
    const cabs = row({ a: 40 }),
      loose = whole(cabs);
    delete loose.on;
    const two = addPoint({ ...loose }, 'f', 5, null, copy);
    expect(spans(two)).toEqual([
      [0, 25],
      [25, 40],
    ]);
    expect(two.map((q) => [q.rl, q.rr])).toEqual([
      [24, 0],
      [0, 24],
    ]);
    const side = addPoint({ ...loose }, 'l', 10, null, copy);
    expect(side[0].rl).toBe(10);
    expect(side[1]).toMatchObject({ w: 14, x: -0.375, y: 7 });
    expect(total(side)).toBeCloseTo(total([loose]));
  });
  it('needs room on both sides', () => {
    const cabs = row({ a: 40 }),
      m = whole(cabs);
    expect(addPoint(m, 'f', 19.5, runs(cabs)[0], copy)).toBeNull();
  });
  it('snaps to the ends of cabinets first, then to half an inch', () => {
    expect(snapTo(29.2, [0, 30, 66], 1, 0)).toBe(30);
    expect(snapTo(12.3, [0, 30, 66], 1, 0)).toBe(12.5);
    expect(snapTo(12.3, [], 1, 0.25)).toBe(12.25);
  });
  it('has a name that stays when the cabinets are copied', () => {
    const [r] = runs(row({ a: 30, b: 36 }));
    expect(anchorAt(r, 30)).toEqual({ k: 'a:0', f: 1 });
    expect(anchorAt(r, 48)).toEqual({ k: 'b:0', f: 0.5 });
    const m = rename({ on: ['b:0'], from: { k: 'b:0', f: 0.5 }, to: { t: 3 } }, (id) =>
      id === 'b' ? 'q' : undefined,
    );
    expect(m).toEqual({ on: ['q:0'], from: { k: 'q:0', f: 0.5 }, to: { t: 3 } });
  });
  it('is only on moldings that were divided', () => {
    expect([isPiece({}), isPiece({ side: 'a', code: 'SM8' }), isPiece({ from: {} })]).toEqual([
      false,
      false,
      true,
    ]);
  });
});

describe('the automatic button, off and on again', () => {
  const cabs = row({ a: 30, b: 36 });
  it('takes the pieces of the plain one away, and makes another one whole', () => {
    const two = point(cabs, whole(cabs, 'CM'), 'f', 0);
    expect(restored(two, 'crown', runs(cabs), 'CM')).toEqual([]);
    const dove = point(cabs, { ...whole(cabs, 'CM'), color: 'SD' }, 'f', 0),
      [one, ...none] = after(cabs, restored(dove, 'crown', runs(cabs), 'CM'));
    expect([one.w, one.rl, one.rr, one.color, none.length]).toEqual([66, 24, 24, 'SD', 0]);
    const [cut] = after(cabs, takeLeg(whole(cabs, 'CM'), 'l', copy));
    expect(after(cabs, restored([cut], 'crown', runs(cabs), 'CM'))[0].rl).toBe(24);
    /* other kinds stay as they are */
    expect(restored([...two], 'toe', runs(cabs), 'TK8')).toHaveLength(2);
  });
});

describe('a line', () => {
  const own = { type: 'molding', code: 'FBM8', line: true };
  const cabs = row({ a: 40 }),
    straight = () => {
      const m = after(cabs, [{ ...whole(cabs), cut: { rl: 0, rr: 0 } }])[0];
      return m;
    };
  it('goes square to the molding or on in line with it, the way the pointer is', () => {
    const m = straight(),
      at = (p) => lineFrom(m, 'r', p);
    /* forward, into the room */
    expect(at([41, 50])).toMatchObject({ rot: 90, x: 39.625, w: 26, y: 37 });
    /* along the side of the cabinet */
    expect(at([42, 10])).toMatchObject({ rot: 270, x: 40.375, w: 14, y: 17 });
    /* further along the front */
    expect(at([60, 25])).toMatchObject({ rot: 0, x: 50, w: 20, y: 24.375 });
    /* never back over itself */
    expect(at([10, 25]).rot).not.toBe(0);
    expect(lineFrom(m, 'l', [-12, 20])).toMatchObject({ rot: 0, x: -6, w: 12 });
    expect(lineFrom(m, 'l', [1, 44])).toMatchObject({ rot: 270, x: 0.375, w: 20, y: 34 });
  });
  it('meets the molding with a mitered corner, in every direction', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom('l', 'r'),
        fc.integer({ min: 0, max: 359 }),
        fc.boolean(),
        fc.integer({ min: 4, max: 60 }),
        (end, rot, fwd, long) => {
          const m = { ...straight(), rot, x: 100, y: 100 },
            [l, r] = moldEnds(m),
            p = end === 'l' ? l : r,
            q = toWorld({ ...m, x: p[0], y: p[1] }, 0, fwd ? long : -long),
            line = { ...lineFrom(m, end, q), id: 'x', ...own };
          delete m.on;
          expect(line.w).toBeCloseTo(long);
          meet([m, line]);
          const t = fwd ? 90 : -90;
          expect(end === 'l' ? [m.tl, line.tr] : [m.tr, line.tl]).toEqual([t, t]);
          /* taken away again: both ends are straight */
          line.x += 5;
          m.line = true;
          meet([m, line]);
          expect([m.tl, m.tr, line.tl, line.tr]).toEqual([0, 0, 0, 0]);
        },
      ),
    );
  });
  it('from the middle turns its face when the piece on that side goes away', () => {
    const two = point(cabs, straight(), 'f', 0),
      line = { ...lineFrom(two[0], 'r', [20, 50]), id: 'x', ...own };
    let all = after(cabs, [...two, line]);
    /* three ends meet: none is cut at an angle */
    expect(all.every((q) => !q.tl && !q.tr)).toBe(true);
    all = after(
      cabs,
      all.filter((q) => q !== two[0]),
    );
    expect(line).toMatchObject({ rot: 270, x: 20.375, tr: 90 });
    expect(all[0].tl).toBe(90);
  });
  it('goes along when the cabinets of its molding move', () => {
    const m = straight(),
      a = { ...lineFrom(m, 'r', [40, 60]), id: 'x', ...own },
      b = { ...lineFrom(a, 'r', [90, 60]), id: 'y', ...own },
      all = [m, a, b],
      free = { ...b, id: 'z', x: 300 },
      was = carry([...all, free]);
    cabs[0].x += 7;
    cabs[0].y += 2;
    after(cabs, all);
    was();
    expect([a.x, a.y]).toEqual([46.625, 44]);
    expect(b.x).toBeCloseTo(72);
    expect(b.y - free.y).toBeCloseTo(2);
    expect(free.x).toBe(300);
    cabs[0].x -= 7;
    cabs[0].y -= 2;
  });
  it('makes a point where it starts, but not at an end', () => {
    const [r] = runs(cabs),
      go = (m, leg, s) => {
        const { list, m: from, end } = bendAt(m, leg, s, r, copy);
        return [
          list.length,
          moldEnds(from)[end === 'l' ? 0 : 1].map((v) => Math.round(v * 100) / 100),
        ];
      },
      m = whole(cabs);
    expect(go(straight(), 'f', 19)).toEqual([1, [40, 24]]);
    expect(go(m, 'f', 10)).toEqual([2, [30, 24]]);
    expect(go(m, 'f', -10)).toEqual([2, [10, 24]]);
    /* at a corner, on a side, and at the end of a side */
    expect(go(m, 'f', 19)).toEqual([2, [40, 24]]);
    expect(go(m, 'r', 10)).toEqual([3, [40, 14]]);
    expect(go(m, 'l', 10)).toEqual([3, [0, 14]]);
    expect(go(m, 'l', 24)).toEqual([2, [0, 0]]);
    /* the pieces are where the cabinets put them */
    const { list } = bendAt(m, 'l', 10, r, copy),
      was = JSON.stringify(list.map((q) => [q.x, q.y, q.w, q.rot]));
    expect(JSON.stringify(after(cabs, list).map((q) => [q.x, q.y, q.w, q.rot]))).toBe(was);
  });
  it('turns over its back', () => {
    const i = { w: 20, d: 0.75, x: 10, y: 5, rot: 0, tl: 0, tr: 0 },
      o = turned(i);
    expect(moldEnds(o)[0]).toEqual(moldEnds(i)[1]);
    expect([o.rot, o.y]).toEqual([180, 4.25]);
  });
});
