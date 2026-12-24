import { findWarnings, mergeWarnings, warningText } from './clearance.js';
import { cosd, sind, toWorld } from './geometry.js';

/* ----- A small stand-in for core.js ----- */
const LEG = { corner: 24, wallcorner: 12 };
export const fronts = (i) => {
  const two = (k, y, h) =>
    i.w <= 22
      ? [{ k, x: 0, y, w: i.w, h, hinge: i.hinge ?? 'L' }]
      : [
          { k, x: 0, y, w: i.w / 2, h, hinge: 'L' },
          { k, x: i.w / 2, y, w: i.w / 2, h, hinge: 'R' },
        ];
  if (i.type === 'base')
    return [{ k: 'drawer', x: 0, y: 27.75, w: i.w, h: 6.75 }, ...two('door', 4.5, 23.25)];
  if (i.type === 'drawerbase') return [{ k: 'drawer', x: 0, y: 4.5, w: i.w, h: 30 }];
  if (i.type === 'sink')
    return [{ k: 'false', x: 0, y: 27.75, w: i.w, h: 6.75 }, ...two('door', 4.5, 23.25)];
  if (i.type === 'blind')
    return [
      { k: 'blank', x: 0, y: 4.5, w: i.w - 15, h: 30 },
      { k: 'drawer', x: i.w - 15, y: 27.75, w: 15, h: 6.75 },
      { k: 'door', x: i.w - 15, y: 4.5, w: 15, h: 23.25, hinge: 'L' },
    ];
  if (i.type === 'wall') return two('door', 0, i.h);
  if (i.type === 'decor') return [{ k: 'blankx', x: 0, y: 0, w: i.w, h: i.h }];
  if (i.type === 'filler' || i.type === 'panel')
    return [{ k: 'blank', x: 0, y: 0, w: i.w, h: i.h }];
  return [];
};
const quads = (i) => {
  const w = i.w / 2,
    d = i.d / 2,
    l = LEG[i.type];
  return (
    l
      ? [
          [-w, -d, w, -d + l],
          [-w, -d + l, -w + l, d],
        ]
      : [[-w, -d, w, d]]
  ).map(([a, b, c, e]) =>
    [
      [a, b],
      [c, b],
      [c, e],
      [a, e],
    ].map((q) => toWorld(i, ...q)),
  );
};
export const K = { fronts, quads, corner: (i) => i.type in LEG };
const SIZE = {
  base: [24, 34.5, 24, 0],
  drawerbase: [24, 34.5, 24, 0],
  sink: [36, 34.5, 24, 0],
  blind: [36, 34.5, 24, 0],
  corner: [36, 34.5, 36, 0],
  filler: [3, 34.5, 24, 0],
  panel: [0.75, 84, 24, 0],
  decor: [23.5, 29.25, 0.75, 4.75],
  wall: [30, 30, 12, 54],
  wallcorner: [24, 30, 24, 54],
  range: [30, 36, 26, 0],
  dish: [24, 34.5, 24, 0],
  fridge: [36, 70, 30, 0],
  micro: [30, 16.5, 16, 52.5],
  top: [48, 1.5, 25.5, 34.5],
  molding: [96, 4, 1, 0],
  opening: [48, 80, 4.5, 0],
  window: [36, 42, 4.5, 38],
};
/* An item with its back left corner at (x, y), turned around that corner */
export const put = (type, id, x, y, rot = 0, o = {}) => {
  const [w, h, d, z] = SIZE[type],
    i = { id, type, w, h, d, z, rot, ...o };
  return {
    ...i,
    x: x + (i.w / 2) * cosd(rot) - (i.d / 2) * sind(rot),
    y: y + (i.w / 2) * sind(rot) + (i.d / 2) * cosd(rot),
  };
};
export const BIG = { w: 400, d: 400, h: 96 };
export const room = (items, o = {}) => ({ room: BIG, walls: [], items, ...o });
export const list = (items, o, k) => mergeWarnings(findWarnings(room(items, o), { ...K, ...k }));
export const inch = (v) => String(Math.round(v * 100) / 100) + '"';
export const say = (items, o, k) => list(items, o, k).map((w) => warningText(w, (id) => id, inch));
/* Along the left wall: the back left corner of an item that starts y from the back wall */
export const left = (type, id, y, o = {}) => put(type, id, 0, y + (o.w ?? SIZE[type][0]), 270, o);
