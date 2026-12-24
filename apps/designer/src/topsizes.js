/* Where the size of each countertop piece is written on the plan: on the piece itself, in a place
   that is free of cabinet codes, dimensions, notes and warnings. Everything is in inches.
   A piece is { x, y, rot, poly, text }: its outline `poly` is measured from (x, y) before turning,
   x along the front and y from back to front. */
import { cosd, degrees, inside, sind, toWorld } from './geometry.js';

/* Letter sizes, from the best to the smallest that is still easy to read */
export const SIZES = [3.6, 3, 2.6];
const GAP = 0.6;
export const textWidth = (text, fs) => text.length * fs * 0.54;
/* Height of the letters themselves, without the empty space of a line */
export const textHeight = (fs) => fs * 0.75;

/* Text is read from below or from the right, like the cabinet codes */
export const upright = (rot) => {
  const a = ((rot % 180) + 180) % 180;
  return a >= 90 ? a - 180 : a;
};
/* The four corners of a box of w by h around (x, y) */
export const quad = (x, y, w, h, rot = 0) =>
  [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map((q) => toWorld({ x, y, rot }, ...q));

/* An outline seen from a piece: the straight box around it, in the measures of the piece */
const seenFrom = (i, q) => {
  const c = cosd(i.rot),
    s = sind(i.rot),
    X = q.map(([x, y]) => (x - i.x) * c + (y - i.y) * s),
    Y = q.map(([x, y]) => (y - i.y) * c - (x - i.x) * s);
  return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)];
};
const hits = (a, x, y, hw, hh) =>
  a.reduce(
    (n, b) => n + (x - hw < b[2] && x + hw > b[0] && y - hh < b[3] && y + hh > b[1] ? 1 : 0),
    0,
  );
/* How much of a text these areas cover, from 0 to 1 for each */
const covered = (a, x, y, hw, hh) =>
  a.reduce((n, b) => {
    const w = Math.min(x + hw, b[2]) - Math.max(x - hw, b[0]),
      h = Math.min(y + hh, b[3]) - Math.max(y - hh, b[1]);
    return n + (w > 0 && h > 0 ? (w * h) / (4 * hw * hh) : 0);
  }, 0);
/* From a to b in steps of about an inch, both ends and the middle included, and what of `more`
   is between them; the middle comes first */
const steps = (a, b, more = []) => {
  if (b < a) return [];
  const n = 2 * Math.ceil((b - a) / 2);
  return [
    ...(n ? Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n) : [a]),
    ...more.filter((v) => v > a && v < b),
  ].sort((v, w) => Math.abs(v - (a + b) / 2) - Math.abs(w - (a + b) / 2));
};

/* A line from a to b in short pieces: the more pieces a text covers, the worse its place is */
export function dashes(a, b, long = 3) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    n = Math.max(1, Math.ceil(l / long)),
    rot = degrees(b[0] - a[0], b[1] - a[1]);
  return Array.from({ length: n }, (_, k) => {
    const t = (k + 0.5) / n;
    return quad(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, l / n, 0.6, rot);
  });
}
/* taken: outlines that must stay readable. busy: areas such as wall cabinets, where
   the size could be taken for theirs.
   lines: pieces of strong lines, which are better crossed than covered along their length.
   solid: cabinets and appliances, only for a text that has to stand beside its piece. */
export function placeSizes(pieces, { taken = [], busy = [], lines = [], solid = [] } = {}) {
  const used = [...taken],
    out = new Map(),
    room = (p) => {
      const [a, b, c, d] = seenFrom({ x: 0, y: 0, rot: 0 }, p.poly);
      return (c - a) * (d - b);
    };
  /* small pieces have the fewest places, so they choose first */
  for (const p of [...pieces].sort((a, b) => room(a) - room(b))) {
    const spot = bestSpot(
      p,
      used.map((q) => seenFrom(p, q)),
      busy.map((q) => seenFrom(p, q)),
      lines.map((q) => seenFrom(p, q)),
      solid.map((q) => seenFrom(p, q)),
    );
    used.push(quad(spot.x, spot.y, textWidth(p.text, spot.fs), textHeight(spot.fs), spot.rot));
    out.set(p, spot);
  }
  return pieces.map((p) => out.get(p));
}
function bestSpot(p, taken, busy, lines, solid) {
  const [x0, y0, x1, y1] = seenFrom({ x: 0, y: 0, rot: 0 }, p.poly),
    mx = (x0 + x1) / 2,
    my = (y0 + y1) / 2,
    shape = p.poly.map(([x, y]) => ({ x, y }));
  /* only what is on the piece matters there */
  const near = (a) =>
      a.filter((b) => b[0] < x1 + 1 && b[2] > x0 - 1 && b[1] < y1 + 1 && b[3] > y0 - 1),
    on = near(taken),
    areas = near(busy),
    strong = near(lines);
  const fits = (x, y, hw, hh) =>
    [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ].every(([a, b]) => inside(shape, x + a, y + b));
  let best = null;
  const look = (x, y, hw, hh, fs, turn, extra, inTheWay) => {
    /* the plan is drawn again at every move of the mouse: leave a place that cannot win at once */
    const least = 0.04 * Math.abs(x - mx) + 0.02 * Math.abs(y - my) + extra;
    if (best && least >= best.cost) return;
    if (inTheWay === on && !fits(x, y, hw, hh)) return;
    const cost =
      least +
      1000 * hits(inTheWay, x, y, hw + GAP, hh + GAP) +
      20 * covered(areas, x, y, hw, hh) +
      3 * hits(strong, x, y, hw, hh);
    if (!best || cost < best.cost) {
      const [wx, wy] = toWorld(p, x, y);
      best = { cost, x: wx, y: wy, rot: upright(p.rot + turn), fs };
    }
  };
  for (const [n, fs] of SIZES.entries()) {
    const w = textWidth(p.text, fs) / 2,
      h = textHeight(fs) / 2,
      /* right beside something that is in the way, for narrow free strips */
      beside = (k, half) =>
        [...on, ...areas].flatMap((b) => [b[k] - half - 1.1 * GAP, b[k + 2] + half + 1.1 * GAP]);
    for (const [hw, hh, turn] of [
      [w, h, 0],
      [h, w, 90],
    ])
      for (const x of steps(x0 + hw + GAP, x1 - hw - GAP, beside(0, hw)))
        for (const y of steps(y0 + hh + GAP, y1 - hh - GAP, beside(1, hh)))
          look(x, y, hw, hh, fs, turn, 8 * n + (turn ? 4 : 0), on);
    /* smaller letters only when they stand much better */
    if (best && best.cost < 8 * (n + 1)) return best;
  }
  if (best && best.cost < 1000) return best;
  /* no free place on the piece: beside it, in front first */
  const fs = SIZES[1],
    w = textWidth(p.text, fs) / 2,
    h = textHeight(fs) / 2,
    all = [...taken, ...solid];
  for (const x of steps(Math.min(x0 + w, mx), Math.max(x1 - w, mx)))
    look(x, y1 + h + 1.5, w, h, fs, 0, 20, all);
  for (const x of [x0 - h - 1.5, x1 + h + 1.5]) look(x, my, h, w, fs, 90, 40, all);
  return best;
}
