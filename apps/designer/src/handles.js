/* Handles: their shapes, their finishes and where they are on a front. Pure and unit-tested; the solid
   shapes themselves are in handles3d.js. P.style.handle is the finish ('none': no handles) and
   P.style.hshape the shape; without it they are the slim bars that every older design has. */
import { knobY } from './knobs.js';

/* door, drawer: what is on each kind of front. icon: seen from the side, in 40 x 24 */
export const SHAPES = {
  bar: {
    name: 'Slim bar pulls',
    door: 'bar',
    drawer: 'bar',
    icon: 'M4 8h32M10 8v9M30 8v9',
  },
  square: {
    name: 'Square bar pulls',
    door: 'square',
    drawer: 'square',
    icon: 'M6 17V6h28v11h-4V10H10v7z',
  },
  arch: {
    name: 'Arched pulls',
    door: 'arch',
    drawer: 'arch',
    icon: 'M4 17h4M32 17h4M6 17C8 3 32 3 34 17M9 17C12 7 28 7 31 17',
  },
  trad: {
    name: 'Traditional pulls',
    door: 'trad',
    drawer: 'trad',
    icon: 'M3 8h5q12-6 24 0h5v2h-5q-12 6-24 0H3zM9 11v6M31 11v6M6 17h6M28 17h6',
  },
  cup: {
    name: 'Cup pulls and knobs',
    door: 'knob',
    drawer: 'cup',
    icon: 'M3 17q0-11 10-11t10 11zM32 11a3.5 3.5 0 1 0 .01 0z',
  },
  mixed: {
    name: 'Bar pulls and knobs',
    door: 'knob',
    drawer: 'bar',
    icon: 'M2 10h22M6 10v7M20 10v7M33 10a3.5 3.5 0 1 0 .01 0z',
  },
  knob: {
    name: 'Round knobs',
    door: 'knob',
    drawer: 'knob',
    icon: 'M12 9q0-4 8-4t8 4-6 4v4h3M18 13v4h-3h10M12 9q0 4 6 4h4',
  },
  edge: {
    name: 'Edge pulls',
    door: 'edge',
    drawer: 'edge',
    icon: 'M6 8h24q3 0 3 3v6M6 11h22q2 0 2 2v4h3',
  },
};
/* metal and rough are for the 3D view. Black, brass, nickel and none are as they always were. */
export const FINISHES = {
  black: { name: 'Matte black', swatch: '#1b1c1e', color: '#141517', metal: 0.4, rough: 0.38 },
  brass: { name: 'Brass', swatch: '#b8934a', color: '#b98f45', metal: 1, rough: 0.26 },
  nickel: { name: 'Brushed nickel', swatch: '#b9bcbe', color: '#c3c5c7', metal: 1, rough: 0.26 },
  gold: { name: 'Brushed gold', swatch: '#dcb96a', color: '#dfba6c', metal: 1, rough: 0.36 },
  champagne: {
    name: 'Champagne bronze',
    swatch: '#b99b7c',
    color: '#bd9d7e',
    metal: 1,
    rough: 0.34,
  },
  chrome: {
    name: 'Polished chrome',
    swatch: 'linear-gradient(135deg,#f6f8f9 25%,#9fa6ab 50%,#eef1f2 60%,#c6cbce)',
    color: '#e3e6e8',
    metal: 1,
    rough: 0.05,
  },
  bronze: {
    name: 'Oil rubbed bronze',
    swatch: '#4a3325',
    color: '#46301f',
    metal: 0.75,
    rough: 0.42,
  },
  none: { name: 'None', swatch: '#fff', color: '#888', metal: 1, rough: 0.26 },
};
export const shapeOf = (style) =>
  Object.hasOwn(SHAPES, style.hshape ?? '') ? style.hshape : 'bar';
export const finishOf = (style) =>
  FINISHES[Object.hasOwn(FINISHES, style.handle ?? '') ? style.handle : 'black'];
/* As it is written on the price list */
export const handleName = (style) =>
  style.handle === 'none'
    ? 'None'
    : `${SHAPES[shapeOf(style)].name}, ${finishOf(style).name.toLowerCase()}`;

/* How thick a front is, how deep the panel in its middle lies, and how wide the frame around it is */
export const FACE = 0.75,
  PANEL = 0.36;
export const frameOf = (h) => (h < 8 ? 1.6 : 2.5);
/* From here on a drawer has two knobs */
const WIDE = 30;

/* The handles on front f (x, y: its lower left corner, w, h, k, hinge, hp: where the user wants it),
   which hangs with a small gap around it. slab: a front without a frame.
   Each one: kind, x and y of its middle, l: its length, lies: it lies, z: the surface it stands on. */
export function handlesOn(shape, f, slab = false) {
  if (!['door', 'glass', 'drawer', 'pull'].includes(f.k)) return [];
  const w = f.w - 0.25,
    h = f.h - 0.25,
    x = f.x + f.w / 2,
    y = f.y + f.h / 2,
    s = SHAPES[shape] ?? SHAPES.bar;
  if (f.k === 'drawer' || f.k === 'pull') {
    const kind = s.drawer,
      long = Math.min(w * 0.45, w > 24 ? 9 : 6),
      tall = f.k === 'pull';
    if (kind === 'bar')
      return [{ kind, x, y: tall ? y + h / 2 - 2.6 : y, l: long, lies: true, z: FACE }];
    if (kind === 'edge') return [{ kind, x, y: y + h / 2, l: long, lies: true, z: FACE }];
    /* on the rail of a tall front, in the middle of a drawer */
    const at = {
      kind,
      x,
      y: tall ? y + h / 2 - frameOf(h) / 2 : y,
      l: kind === 'knob' ? 1.25 : kind === 'cup' ? Math.min(3.6, w * 0.6) : long,
      lies: true,
      z: slab || tall ? FACE : PANEL,
    };
    return kind === 'knob' && f.w >= WIDE
      ? [-1, 1].map((q) => ({ ...at, x: x + (q * w) / 4 }))
      : [at];
  }
  const kind = s.door,
    out = f.hinge === 'L' ? 1 : -1,
    l = kind === 'knob' ? 1.25 : kind === 'edge' ? 4 : 5.5,
    ins = kind === 'edge' ? 0 : slab ? 1.6 : kind === 'bar' ? 1.2 : 1.25;
  return [
    {
      kind,
      x: x + out * (w / 2 - ins),
      y: knobY(f.hp, y - h / 2, h, l, 2),
      l,
      lies: false,
      z: FACE,
      /* the side of the door it is at: 1 is right */
      out,
    },
  ];
}

const n = (v) => Math.round(v * 100) / 100;
/* A handle on a drawing whose y goes down from `top` */
export function handleMark(p, top) {
  const x = p.x,
    y = top - p.y,
    box = (a, b, w, h, r = 0) =>
      `<rect class="dk" x="${n(a)}" y="${n(b)}" width="${n(w)}" height="${n(h)}"${r ? ` rx="${r}"` : ''}/>`,
    long = (t, r) =>
      p.lies ? box(x - p.l / 2, y - t / 2, p.l, t, r) : box(x - t / 2, y - p.l / 2, t, p.l, r);
  if (p.kind === 'knob') return `<circle class="dk" cx="${n(x)}" cy="${n(y)}" r="0.65"/>`;
  if (p.kind === 'cup') {
    const a = p.l / 2;
    return `<path class="dk" d="M${n(x - a)} ${n(y + 0.7)}C${n(x - a)} ${n(y - 1.2)} ${n(x + a)} ${n(y - 1.2)} ${n(x + a)} ${n(y + 0.7)}Z"/>`;
  }
  if (p.kind === 'edge')
    return p.lies
      ? box(x - p.l / 2, y, p.l, 0.45)
      : box(p.out > 0 ? x - 0.45 : x, y - p.l / 2, 0.45, p.l);
  if (p.kind === 'trad')
    return (
      long(0.45, 0.2) +
      (p.lies
        ? `<ellipse class="dk" cx="${n(x)}" cy="${n(y)}" rx="${n(p.l * 0.3)}" ry="0.42"/>`
        : `<ellipse class="dk" cx="${n(x)}" cy="${n(y)}" rx="0.42" ry="${n(p.l * 0.3)}"/>`)
    );
  return p.kind === 'arch' ? long(0.6, 0.3) : long(0.6);
}
