import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { drop, mirror, soap, spoons, towel } from './extras.js';
import * as FIT from './fittings.js';
import { meter } from './develop.js';
import { brightness, disc, rect, sunlight } from './lights.js';
import { pack } from './pack.js';
import { collect } from './scene.js';

const mat = (o) => new T.MeshPhysicalMaterial(o);

describe('reading the 3D scene', () => {
  it('gives every visible mesh once, with shared materials and pictures', () => {
    const map = new T.Texture({ width: 64, height: 32 }),
      wood = mat({ color: '#ffffff', map, roughness: 0.4 }),
      pane = mat({ color: '#ffffff' }),
      g = new T.Group(),
      box = new T.BoxGeometry(2, 2, 2);
    const a = new T.Mesh(box, wood),
      b = new T.Mesh(box, wood),
      c = new T.Mesh(box, pane),
      hidden = new T.Group();
    b.position.set(10, 0, 0);
    hidden.visible = false;
    hidden.add(new T.Mesh(box, wood));
    g.add(a, b, c, hidden);
    g.updateMatrixWorld(true);
    const s = collect([g], { describe: (m) => (m === pane ? { glass: true } : undefined) });
    expect(s.meshes.map((m) => m.mat)).toEqual([0, 0, 1]);
    expect(s.textures).toHaveLength(1);
    expect(s.mats[0]).toMatchObject({ rough: 0.4, flags: 0, tex: [0, -1, -1] });
    expect(s.mats[1]).toMatchObject({ flags: 1, tex: [-1, -1, -1] });
    expect(pack(s.meshes).count).toBe(36);
  });

  it('knows a pane that shows the picture outside', () => {
    const map = new T.Texture({ width: 60, height: 40 }),
      m = new T.Mesh(new T.PlaneGeometry(30, 40), new T.MeshBasicMaterial({ map }));
    m.updateMatrixWorld(true);
    const s = collect([m], { describe: () => ({ view: 60, emit: [2, 2, 2] }) });
    /* 1: light goes through, 8: a picture this far behind it */
    expect(s.mats[0]).toMatchObject({ flags: 9, spread: 60, emit: [2, 2, 2], tex: [0, -1, -1] });
  });

  it('splits a mesh with several materials', () => {
    const m = new T.Mesh(
      new T.BoxGeometry(1, 1, 1),
      Array.from({ length: 6 }, () => mat({})),
    );
    m.updateMatrixWorld(true);
    const s = collect([m], {});
    expect(s.meshes).toHaveLength(6);
    expect(s.mats).toHaveLength(6);
    expect(pack(s.meshes).count).toBe(12);
  });

  it('reads interleaved numbers, as in downloaded models', () => {
    const q = new T.BufferGeometry(),
      data = new T.InterleavedBuffer(new Float32Array([0, 0, 0, 9, 1, 0, 0, 9, 0, 1, 0, 9]), 4);
    q.setAttribute('position', new T.InterleavedBufferAttribute(data, 3, 0));
    const m = new T.Mesh(q, mat({}));
    m.updateMatrixWorld(true);
    expect([...collect([m], {}).meshes[0].pos]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  });
});

describe('light', () => {
  it('knows the size, direction and brightness of a lamp', () => {
    const l = rect({
      pos: [0, 90, 0],
      n: [0, -1, 0],
      u: [1, 0, 0],
      w: 10,
      h: 4,
      color: '#ffffff',
      power: 5,
    });
    expect(l).toMatchObject({ kind: 0, area: 40, u: [5, 0, 0], color: [5, 5, 5] });
    expect(Math.hypot(...l.v)).toBe(2);
    expect(l.power).toBeCloseTo(5);
    expect(disc({ pos: [0, 0, 0], r: 2, color: '#ffffff', power: 1 }).area).toBeCloseTo(
      4 * Math.PI,
    );
    expect(brightness(sunlight([0, 1, 0], '#ffffff', 7).color)).toBeCloseTo(7);
  });

  it('is measured darker when a part of the room is in the sun', () => {
    const room = (sunny, noisy) => {
      const l = [];
      for (let i = 0; i < 100; i++) l.push(...Array(3).fill(i < sunny ? 20 : 1));
      return meter(l, Array(300).fill(0.9), 0.7, 3, 1, noisy)[0];
    };
    expect(room(5)).toBeCloseTo(room(0));
    expect(room(20)).toBeLessThan(room(0) / 3);
    /* single bright points of a noisy picture are not the sun */
    expect(room(20, true)).toBeCloseTo(room(0));
  });

  it('is measured without the colour of the kitchen', () => {
    const under = (light, colour) => {
      const l = [],
        c = [];
      for (let i = 0; i < 100; i++) {
        l.push(...colour.map((v, k) => v * light[k]));
        c.push(...colour);
      }
      return meter(l, c, 0.8, 3);
    };
    const white = under([2, 2, 2], [0.9, 0.9, 0.9]),
      green = under([2, 2, 2], [0.2, 0.3, 0.15]);
    white.forEach((v, k) => expect(green[k]).toBeCloseTo(v));
    expect(white[0]).toBeCloseTo(0.4);
    /* warm light is made more neutral */
    const warm = under([2, 1.6, 1], [0.5, 0.5, 0.5]);
    expect(warm[2]).toBeGreaterThan(warm[0]);
    expect(meter([], [], 0.8)).toEqual([1, 1, 1]);
  });
});

describe('things made for the photo', () => {
  const mats = Object.fromEntries(
    ['steel', 'dark', 'body', 'iron', 'brass', 'knob', 'lamp', 'trim', 'gls', 'por'].map((k) => [
      k,
      mat({}),
    ]),
  );
  const bx = (g, m, w, h, d, x, y, z) => {
      expect(Math.min(w, h, d)).toBeGreaterThan(0);
      const e = new T.Mesh(new T.BoxGeometry(w, h, d), m);
      e.position.set(x, y, z);
      g.add(e);
      return e;
    },
    cyl = (g, m, r, l, x, y, z, ax) => {
      const e = new T.Mesh(new T.CylinderGeometry(r, r, l, 8), m);
      e.position.set(x, y, z);
      if (ax === 'x') e.rotation.z = Math.PI / 2;
      if (ax === 'z') e.rotation.x = Math.PI / 2;
      g.add(e);
      return e;
    };
  const kit = { bx, cyl, mats };
  const size = (make) => {
    const g = new T.Group();
    make(g);
    const b = new T.Box3().setFromObject(g);
    for (const v of [...b.min, ...b.max]) expect(Number.isFinite(v)).toBe(true);
    return b;
  };

  it.each([
    [FIT.range, 30, 36, 26],
    [FIT.range, 36, 36, 26],
    [FIT.range, 48, 36, 26],
    [FIT.dishwasher, 18, 34.5, 24],
    [FIT.dishwasher, 24, 34.5, 24],
    [FIT.fridge, 30, 67, 30],
    [FIT.fridge, 48, 84, 25],
    [FIT.hood, 30, 30, 20],
    [FIT.hood, 48, 24, 22],
  ])('an appliance keeps the size of the plan: %o %d x %d x %d', (make, w, h, d) => {
    const b = size((g) => make(g, kit, w, h, d));
    expect(b.max.x - b.min.x).toBeLessThanOrEqual(w);
    expect(b.max.x - b.min.x).toBeGreaterThan(w - 0.5);
    expect(b.min.x).toBeCloseTo(-b.max.x, 1);
    expect(b.min.y).toBeGreaterThan(-0.3);
    /* grates stand a little above the cooktop, handles in front of the doors */
    expect(b.max.y).toBeGreaterThan(h - 0.8);
    expect(b.max.y).toBeLessThan(h + 1.7);
    expect(b.min.z).toBeGreaterThanOrEqual(-d / 2 - 0.01);
    expect(b.max.z).toBeLessThan(d / 2 + 3);
  });

  it('a sink stays under the countertop and a faucet stands on it', () => {
    const s = size((g) => FIT.sink(g, kit, mats.steel, -15, 15, -8, 9, 34.5, 9));
    expect(s.max.y).toBeLessThanOrEqual(34.5);
    expect(s.min.y).toBeGreaterThan(24);
    const f = size((g) => FIT.faucet(g, kit, mats.steel, 36, -10, 1));
    expect(f.min.y).toBeGreaterThanOrEqual(35.9);
    /* the water falls into the bowl */
    expect(f.max.z).toBeGreaterThan(-4);
    expect(f.max.z).toBeLessThan(4);
  });

  it('a window stays inside its opening', () => {
    const b = size((g) => FIT.sashes(g, kit, { a: -14, b: 14, y0: 44, y1: 80, u: 0 }));
    expect([b.min.x, b.max.x, b.min.y, b.max.y].map(Math.round)).toEqual([-14, 14, 44, 80]);
    expect(b.max.z).toBeLessThan(0);
  });

  it('small things stand on the countertop', () => {
    for (const make of [() => soap(mats.steel), spoons]) {
      const b = size((g) => g.add(make()));
      expect(b.min.y).toBeGreaterThan(-0.05);
      expect(b.min.y).toBeLessThan(0.05);
    }
    const m = size((g) => g.add(mirror(24, 30, mats.steel)));
    expect(m.max.x - m.min.x).toBeCloseTo(24.1, 0);
    expect(m.min.z).toBeGreaterThan(-0.1);
    const t = size((g) => g.add(towel(12, 14, 11, '#ffffff')));
    expect(t.min.y).toBeCloseTo(-14);
  });

  it('a ball comes to rest on the floor, in a bowl, or on another ball', () => {
    const flat = () => 0,
      bowl = (x, z) => Math.hypot(x, z) ** 2 / 10;
    expect(drop(0, 0, 1, flat)).toBeCloseTo(1);
    expect(drop(5, 0, 1, flat, [[0, 1, 0, 1]])).toBeCloseTo(1);
    expect(drop(0, 0, 1, flat, [[0, 1, 0, 1]])).toBeCloseTo(3);
    expect(drop(1, 0, 1, flat, [[0, 1, 0, 1]])).toBeCloseTo(1 + Math.sqrt(3));
    expect(drop(4, 0, 1, bowl)).toBeGreaterThan(2.6);
    expect(drop(0, 0, 1, () => -Infinity)).toBeNull();
  });
});
