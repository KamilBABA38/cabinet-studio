/* The backsplash: which parts of the walls it covers. The price list, the 3D view and the elevations
   all ask here, so the square feet on the quote are always those in the picture.
   Inches. Pure functions: no DOM and no app state.

   There are two kinds:
   - tile, or the countertop's material at full height: behind counters and ranges, up to the wall
     cabinets, and less the windows, doors and openings;
   - the 4" strip: a low piece of the countertop's own material that stands on the countertop. */
import * as G from './geometry.js';

/* The name of the 4" strip in P.style.splash */
export const STRIP = '4in';
export const STRIP_H = 4;
/* Where tile ends when there is no wall cabinet above */
const TILE_TOP = 54;
/* Casing beside a window or door, and the sill below it: see wall() in view3d.js */
const CASING = 3,
  SILL = 1.2;
/* Two pieces of countertop this close together are one */
const JOINT = 0.3;
/* Tile goes on over a gap this wide: a filler, or a cabinet that is not quite in the corner */
const GAP = 4;

const BASE_H = 34.5;
/* The strip is as thick as the countertop, but a thick front edge does not make it thicker */
export const stripThick = (thick) => Math.min(thick, 1.5);

/* Windows, doors and openings on face f, with their casing */
const holes = (k, f) =>
  k.opens(f).flatMap((o) => {
    const s = G.along(f, o.x, o.y),
      z = Math.max(o.z, 0.01),
      top = Math.min(o.z + o.h, f.h - 0.5);
    return top > z + 1
      ? [{ s0: s - o.w / 2 - CASING, s1: s + o.w / 2 + CASING, z, top, sill: z - SILL }]
      : [];
  });
/* The back of an item is at face f. A corner cabinet has a back on two walls. */
const backTo = (i, f) =>
  G.sameRot(i.rot, f.rot) || (i.corner && G.sameRot(i.rot + 270, f.rot)) || false;

/* Cuts the wall at every place where something begins or ends, asks `height` for what stands between
   two cuts, and joins equal neighbours. Overlapping cabinets therefore never count twice. */
function pieces(f, spans, others, height) {
  const cuts = [...spans, ...others]
      .flatMap((q) => [q.s0, q.s1])
      .map((v) => Math.max(0, Math.min(f.len, v)))
      .sort((a, b) => a - b),
    out = [];
  for (let n = 1; n < cuts.length; n++) {
    const a = cuts[n - 1],
      b = cuts[n],
      mid = (a + b) / 2,
      at = (q) => mid > q.s0 && mid < q.s1;
    if (b - a < 1e-6) continue;
    const on = spans.filter(at),
      p = on.length && height(on, at),
      last = out.at(-1);
    if (!p || p.y1 - p.y0 <= 0.3) continue;
    if (last && a - last.b < 1e-6 && last.y0 === p.y0 && last.y1 === p.y1 && last.mat === p.mat)
      last.b = b;
    else out.push({ key: f.key, a, b, ...p });
  }
  return out.filter((p) => p.b - p.a >= 0.05);
}

/* Another wall meets face f at s, one of its two ends */
const cornerAt = (k, f, s) => {
  const p = G.at(f, s, 3);
  return k.faces.some((g) => {
    const a = G.along(g, ...p);
    return (
      g !== f &&
      !g.open &&
      Math.abs(G.off(g, ...p)) < 1 &&
      a > -1 &&
      a < g.len + 1 &&
      !G.sameRot(g.rot, f.rot) &&
      !G.sameRot(g.rot + 180, f.rot)
    );
  });
};
/* The small gaps between the spans, and from there to a corner of the room */
function gaps(k, f, spans) {
  const S = spans.toSorted((p, q) => p.s0 - q.s0),
    tall = k.items
      .filter((i) => !i.upper && i.type !== 'top' && i.z + i.h > TILE_TOP && G.touching(i, f))
      .map((i) => G.span(i, f)),
    out = [],
    close = (s0, s1, y0) => {
      const mid = (s0 + s1) / 2;
      if (s1 - s0 > 1e-6 && s1 - s0 <= GAP && !tall.some((q) => mid > q.s0 && mid < q.s1))
        out.push({ s0, s1, y0 });
    };
  if (!S.length) return out;
  if (S[0].s0 <= GAP && cornerAt(k, f, 0)) close(0, S[0].s0, S[0].y0);
  let end = S[0];
  for (const q of S) {
    close(end.s1, q.s0, Math.max(end.y0, q.y0));
    if (q.s1 > end.s1) end = q;
  }
  if (f.len - end.s1 <= GAP && cornerAt(k, f, f.len)) close(end.s1, f.len, end.y0);
  return out;
}

function tile(k, f) {
  const low = (work) => Math.max(BASE_H + k.thick, work ?? 0),
    spans = k.items
      .filter(
        (i) =>
          i.type !== 'top' &&
          i.type !== 'panel' &&
          (i.work != null || i.type === 'range') &&
          G.touching(i, f) &&
          backTo(i, f),
      )
      /* what a thicker countertop hides is not tiled */
      .map((i) => ({ ...G.span(i, f), y0: low(i.work) })),
    /* where the run on the next wall stands in the corner with its side, and the stone between two
       connected countertops */
    ends = counterEdges(k, f, GAP, GAP)
      .filter((q) => !q.back || q.fill)
      .map((q) => ({ s0: q.s0, s1: q.s1, y0: low(q.work) })),
    all = [...spans, ...ends],
    ups = k.items
      .filter((i) => i.upper && G.touching(i, f))
      .map((i) => ({ ...G.span(i, f), z: i.z })),
    H = holes(k, f);
  return pieces(f, [...all, ...gaps(k, f, all)], [...ups, ...H], (on, at) => {
    const u = ups.filter(at).map((q) => q.z);
    return {
      y0: Math.min(...on.map((q) => q.y0)),
      y1: Math.min(f.h, ...(u.length ? u : [TILE_TOP]), ...H.filter(at).map((o) => o.sill)),
      mat: null,
    };
  });
}

/* Where countertops meet face f. `back`: the countertop runs along this wall. A short end that only
   meets the wall counts when the countertop goes on along that wall, as in a blind corner.
   reach: how far from the wall it can be. joint: the widest gap in a countertop that goes on. */
function counterEdges(k, f, reach = 1, joint = JOINT) {
  const all = [];
  for (const i of k.items) {
    if (!i.top) continue;
    const long = Math.max(i.w, i.d) - 0.01;
    i.top.forEach((a, n) => {
      const b = i.top[(n + 1) % i.top.length],
        s = [a, b].map((q) => G.along(f, ...q)).sort((p, q) => p - q),
        o = [a, b].map((q) => G.off(f, ...q));
      /* as near as an item has to be to stand against the wall: see touching() */
      if (Math.abs(o[0] - o[1]) > 0.05 || o[0] >= reach || o[0] <= -6 || s[1] - s[0] < 0.05) return;
      const s0 = Math.max(0, s[0]),
        s1 = Math.min(f.len, s[1]);
      if (s1 <= s0) return;
      all.push({
        s0,
        s1,
        work: i.work,
        mat: i.mat,
        back: !!i.fill || backTo(i, f) || (i.type === 'top' && s[1] - s[0] >= long),
        fill: !!i.fill,
      });
    });
  }
  const on = all.filter((q) => q.back),
    ends = new Set(all.filter((q) => !q.back));
  for (let n = 0; n < on.length; n++)
    for (const q of ends)
      if (
        Math.abs(q.work - on[n].work) < 0.1 &&
        q.s0 < on[n].s1 + joint &&
        on[n].s0 < q.s1 + joint
      ) {
        ends.delete(q);
        on.push(q);
      }
  return on;
}

function strip(k, f) {
  const spans = counterEdges(k, f);
  if (!spans.length) return [];
  const H = holes(k, f),
    /* what stands against the wall at the height of the strip, and ranges under a countertop piece
       that runs on behind them */
    stuff = k.items
      .filter((i) => i.type !== 'top' && G.touching(i, f))
      .map((i) => ({ ...G.span(i, f), z0: i.z, z1: i.z + i.h, range: i.type === 'range' }));
  return pieces(f, spans, [...H, ...stuff], (on, at) => {
    const best = on.reduce((p, q) =>
        q.work > p.work || (q.work === p.work && q.back && !p.back) ? q : p,
      ),
      y0 = best.work,
      y1 = y0 + STRIP_H,
      over = H.filter((o) => at(o) && o.top > y0);
    if (over.some((o) => o.z < y1)) return null;
    if (stuff.some((q) => at(q) && (q.range || (q.z0 < y1 - 0.2 && q.z1 > y0 + 0.2)))) return null;
    return { y0, y1: Math.min(y1, f.h, ...over.map((o) => o.sill)), mat: best.mat };
  });
}

/* Strips that meet in a corner of the room are cut at half the angle. ma and mb: how much shorter
   the front of the strip is than its back at the ends a and b (below 0: longer). */
function mitre(list, F, thick) {
  const t = stripThick(thick),
    face = new Map(F.map((f) => [f.key, f]));
  for (const p of list) p.ma = p.mb = 0;
  for (const p of list)
    for (const q of list) {
      const f = face.get(p.key),
        g = face.get(q.key),
        turn = ((g.rot - f.rot + 540) % 360) - 180;
      if (p === q || Math.abs(p.y0 - q.y0) > 0.1 || Math.abs(turn) < 1 || Math.abs(turn) > 150)
        continue;
      const [x, y] = G.at(f, p.b, 0),
        [u, v] = G.at(g, q.a, 0);
      if (Math.hypot(x - u, y - v) < JOINT) p.mb = q.ma = t * Math.tan((turn * Math.PI) / 360);
    }
  return list;
}

/* The pieces of the backsplash. Each lies on the face `key`, from a to b along it and from height y0
   to y1; mat is the countertop material of a strip.
   k.style: P.style.splash. k.faces: all walls. k.opens(face): windows, doors and openings on it.
   k.thick: thickness of the automatic countertops. k.items: the items of the project, each with
     work    height of the countertop on it, also when that is a separate piece; else null
     top     outline of its own countertop in the room, or null
     mat     material of that countertop
     upper   it hangs on the wall
     corner  it is a corner cabinet
     fill    it is the stone between two connected countertops */
export function backsplash(k) {
  if (k.style === 'none') return [];
  const F = k.faces.filter((f) => !f.open);
  return k.style === STRIP
    ? mitre(
        F.flatMap((f) => strip(k, f)),
        F,
        k.thick,
      )
    : F.flatMap((f) => tile(k, f));
}

/* Square feet of wall that the pieces cover */
export const splashArea = (list) => list.reduce((s, p) => s + (p.b - p.a) * (p.y1 - p.y0), 0) / 144;

/* A strip seen from above, in the measures of its wall: x along it, y into the room */
export function stripOutline(p, thick) {
  const t = stripThick(thick);
  return [
    [p.a, 0],
    [p.b, 0],
    [p.b - p.mb, t],
    [p.a + p.ma, t],
  ];
}
