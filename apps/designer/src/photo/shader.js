/* The light of the photo render, in the language of WebGPU. One program follows a ray from the camera
   from surface to surface; at every surface it also asks one light directly. Lengths are inches.
   Written for this app. The methods are public ones: Burley's hash-based Owen scrambling for even
   noise, GGX reflection sampled by visible normals (Dupuy and Benyoub), multiple importance sampling. */
import { STACK } from './bvh.js';

/* Sizes shared with tracer.js */
export const MATS = 256,
  LIGHTS = 64;

const COMMON = /* wgsl */ `
struct Frame {
  inv: mat4x4f,       // picture -> room
  eye: vec4f,         // place of the camera, width of a pixel at distance 1
  ev: vec4f,          // exposure, brightest indirect light
  sun: vec4f,         // towards the sun, size of its disc
  sunLight: vec4f,    // colour, 1 = there is sun
  back: vec4f,        // tint of the sky, 1 = this plain colour instead of the sky
  sky: vec4f,         // turn, strength, brightest value, 1 = the camera is inside the room
  lens: vec4f,        // half opening, distance of the sharp plane, how sharp textures are, number of lights
  right: vec4f, up: vec4f,
  ahead: vec4f,       // , how bright the camera sees the world outside
  size: vec2u,
  bounces: u32,
  spare: u32,
}
@group(0) @binding(0) var<uniform> F: Frame;
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
`;

export const TRACE = /* wgsl */ `${COMMON}
struct Mat {
  color: vec3f, rough: f32,
  emit: vec3f, metal: f32,
  tex: vec3u,          // colour, normal, roughness: 0 none, else kind * 256 + layer + 1
  flags: u32,          // 1 glass pane, 2 thin leaf or shade, 4 brushed along u, 8 picture outside
  bump: f32, shine: f32, light: f32, spread: f32,
}
struct Light {
  pos: vec3f, kind: f32,   // 0 rectangle, 1 disc, 2 window to the sky, 3 soft light nobody sees
  u: vec3f, area: f32,
  v: vec3f, power: f32,
  n: vec3f, spare: f32,
  color: vec3f, spare2: f32,
}
struct Step { first: u32, sample: u32, count: u32, seed: u32 }
@group(0) @binding(1) var<storage, read> nodes: array<vec4f>;
@group(0) @binding(2) var<storage, read> tris: array<vec4f>;
@group(0) @binding(3) var<storage, read> info: array<vec4f>;
@group(0) @binding(4) var<uniform> mats: array<Mat, ${MATS}>;
@group(0) @binding(5) var<uniform> lights: array<Light, ${LIGHTS}>;
@group(0) @binding(6) var<storage, read> blocks: array<u32>;
@group(0) @binding(7) var<storage, read_write> sumC: array<vec4f>;
@group(0) @binding(8) var<storage, read_write> sumA: array<vec4f>;
@group(0) @binding(9) var<storage, read_write> sumN: array<vec4f>;
@group(0) @binding(10) var<uniform> S: Step;
@group(1) @binding(0) var linear: sampler;
@group(1) @binding(1) var colorL: texture_2d_array<f32>;
@group(1) @binding(2) var colorS: texture_2d_array<f32>;
@group(1) @binding(3) var dataL: texture_2d_array<f32>;
@group(1) @binding(4) var dataS: texture_2d_array<f32>;
@group(1) @binding(5) var skyMap: texture_2d<f32>;
@group(1) @binding(6) var round: sampler;

const PI = 3.14159265;
const FAR = 1e20;

/* ----- Even random numbers ----- */
var<private> seed: u32;
var<private> index: u32;
fn mix32(v: u32) -> u32 {
  var x = v;
  x ^= x >> 16u; x *= 0x21f0aaadu; x ^= x >> 15u; x *= 0x735a2d97u; x ^= x >> 15u;
  return x;
}
fn scramble(v: u32, s: u32) -> u32 {
  var x = v + s;
  x ^= x * 0x6c50b47cu; x ^= x * 0xb82f1e52u; x ^= x * 0xc7afe638u; x ^= x * 0x8d22f6e6u;
  return x;
}
fn sobol(v: u32) -> u32 {
  var i = v; var r = 0u; var d = 0x80000000u;
  while (i != 0u) {
    if ((i & 1u) != 0u) { r ^= d; }
    d ^= d >> 1u; i >>= 1u;
  }
  return r;
}
fn unit(v: u32) -> f32 { return f32(v >> 8u) * 5.9604645e-8; }
fn rnd() -> vec2f {
  seed = mix32(seed + 0x9e3779b9u);
  let i = reverseBits(scramble(reverseBits(index), seed));
  let x = reverseBits(scramble(i, seed ^ 0x5bd1e995u));
  let y = reverseBits(scramble(reverseBits(sobol(i)), seed ^ 0x2c1b3c6du));
  return vec2f(unit(x), unit(y));
}

/* a direction of length 1, or b when a has no direction: an invalid ray would try the whole room */
fn unitOr(a: vec3f, b: vec3f) -> vec3f {
  let q = dot(a, a);
  return select(b, a / sqrt(max(q, 1e-20)), q > 1e-12);
}

/* ----- What a ray hits ----- */
var<private> stack: array<u32, ${STACK}>;
var<private> hitT: f32;
var<private> hitTri: u32;
var<private> hitUV: vec2f;
fn safe(d: vec3f) -> vec3f {
  return select(d, vec3f(1e-7), abs(d) < vec3f(1e-7));
}
/* any: stop at the first thing in the way; glass lets light through */
fn trace(o: vec3f, d: vec3f, far: f32, any: bool) -> bool {
  let inv = 1.0 / safe(d);
  var top = 0;
  var node = 0u;
  hitT = far;
  hitTri = 0xffffffffu;
  loop {
    if ((node & ${0x80000000}u) != 0u) {
      let first = node & 0x7ffffffu;
      let last = first + ((node >> 27u) & 15u);
      for (var i = first; i <= last; i++) {
        let a = tris[i * 3u];
        let e1 = tris[i * 3u + 1u].xyz;
        let e2 = tris[i * 3u + 2u].xyz;
        let p = cross(d, e2);
        let k = 1.0 / dot(e1, p);
        let s = o - a.xyz;
        let u = dot(s, p) * k;
        let q = cross(s, e1);
        let v = dot(d, q) * k;
        let t = dot(e2, q) * k;
        if (u >= 0.0 && v >= 0.0 && u + v <= 1.0 && t > 0.0 && t < hitT) {
          if (any) {
            if ((mats[bitcast<u32>(a.w)].flags & 1u) == 0u) { return true; }
          } else {
            hitT = t; hitTri = i; hitUV = vec2f(u, v);
          }
        }
      }
      if (top == 0) { break; }
      top--;
      node = stack[top];
      continue;
    }
    let n0 = nodes[node * 4u];
    let n1 = nodes[node * 4u + 1u];
    let n2 = nodes[node * 4u + 2u];
    let n3 = nodes[node * 4u + 3u];
    let a0 = (n0.xyz - o) * inv; let b0 = (n1.xyz - o) * inv;
    let a1 = (n2.xyz - o) * inv; let b1 = (n3.xyz - o) * inv;
    let l0 = min(a0, b0); let h0 = max(a0, b0);
    let l1 = min(a1, b1); let h1 = max(a1, b1);
    let in0 = max(max(l0.x, l0.y), max(l0.z, 0.0));
    let in1 = max(max(l1.x, l1.y), max(l1.z, 0.0));
    let hit0 = in0 <= min(min(h0.x, h0.y), min(h0.z, hitT)) * 1.0000004;
    let hit1 = in1 <= min(min(h1.x, h1.y), min(h1.z, hitT)) * 1.0000004;
    let r0 = bitcast<u32>(n0.w); let r1 = bitcast<u32>(n1.w);
    if (hit0 && hit1) {
      let swap = in1 < in0;
      stack[top] = select(r1, r0, swap);
      top++;
      node = select(r0, r1, swap);
    } else if (hit0) { node = r0; }
    else if (hit1) { node = r1; }
    else {
      if (top == 0) { break; }
      top--;
      node = stack[top];
    }
  }
  return hitTri != 0xffffffffu;
}
fn unpackDir(v: u32) -> vec3f {
  let e = unpack2x16snorm(v);
  var n = vec3f(e, 1.0 - abs(e.x) - abs(e.y));
  let t = max(-n.z, 0.0);
  n.x += select(t, -t, n.x >= 0.0);
  n.y += select(t, -t, n.y >= 0.0);
  return normalize(n);
}

/* ----- Textures and sky ----- */
/* per: pictures per inch on the surface, w: width of the ray there */
fn tex(id: u32, uv: vec2f, per: f32, w: f32) -> vec4f {
  let kind = (id - 1u) >> 8u; let layer = (id - 1u) & 255u;
  let l = log2(max(per * w, 1e-9)) + F.lens.z;
  switch kind {
    case 0u: { return textureSampleLevel(colorL, linear, uv, layer, l + log2(f32(textureDimensions(colorL).x))); }
    case 1u: { return textureSampleLevel(colorS, linear, uv, layer, l + log2(f32(textureDimensions(colorS).x))); }
    case 2u: { return textureSampleLevel(dataL, linear, uv, layer, l + log2(f32(textureDimensions(dataL).x))); }
    default: { return textureSampleLevel(dataS, linear, uv, layer, l + log2(f32(textureDimensions(dataS).x))); }
  }
}
fn sky(d: vec3f) -> vec3f {
  if (F.back.w > 0.0) { return F.back.rgb * F.sky.y; }
  let uv = vec2f(atan2(d.z, d.x) / (2.0 * PI) + 0.5 + F.sky.x, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / PI);
  return min(textureSampleLevel(skyMap, round, uv, 0.0).rgb, vec3f(F.sky.z)) * F.sky.y * F.back.rgb;
}
/* The same as light on a surface, with less colour: grass and blue sky would tint white window frames */
fn daylight(d: vec3f) -> vec3f { let c = sky(d); return mix(c, vec3f(lum(c)), 0.6); }

/* ----- Surfaces ----- */
struct Surf {
  p: vec3f, n: vec3f, g: vec3f, t: vec3f,
  color: vec3f, f0: vec3f,
  ax: f32, ay: f32, metal: f32, leaf: f32,
}
fn fresnel(f0: vec3f, c: f32) -> vec3f {
  let k = 1.0 - clamp(c, 0.0, 1.0); let k2 = k * k;
  return f0 + (1.0 - f0) * (k2 * k2 * k);
}
fn smith(s: Surf, w: vec3f, b: vec3f) -> f32 {
  let z = abs(dot(w, s.n)); let x = dot(w, s.t) * s.ax; let y = dot(w, b) * s.ay;
  return 2.0 * z / (z + sqrt(z * z + x * x + y * y));
}
/* light from l towards v, times the cosine; in w how likely sample() is to pick l */
fn reflectance(s: Surf, v: vec3f, l: vec3f) -> vec4f {
  let nl = dot(s.n, l); let nv = max(dot(s.n, v), 1e-3);
  if (nl <= 0.0) {
    /* through a leaf */
    return vec4f(s.color * s.leaf * -nl / PI, s.leaf * -nl / PI);
  }
  let pick = lobe(s, nv);
  let b = cross(s.n, s.t);
  let h = normalize(l + v);
  let nh = dot(s.n, h); let hx = dot(h, s.t) / s.ax; let hy = dot(h, b) / s.ay;
  let q = hx * hx + hy * hy + nh * nh;
  let d = 1.0 / (PI * s.ax * s.ay * q * q);
  let gv = smith(s, v, b); let gl = smith(s, l, b);
  let f = fresnel(s.f0, dot(v, h));
  let spec = f * (d * gv * gl / (4.0 * nv));
  let kd = (1.0 - s.metal) * (1.0 - s.leaf) * 1.05;
  let diff = s.color * (kd * nl / PI) * (1.0 - fresnel(s.f0, nl)) * (1.0 - fresnel(s.f0, nv));
  let pdf = (1.0 - s.leaf) * mix(nl / PI, d * gv / (4.0 * nv), pick);
  return vec4f(diff + spec * (1.0 - s.leaf), pdf);
}
/* share of rays that follow the shine instead of the colour */
fn lobe(s: Surf, nv: f32) -> f32 {
  let f = lum(fresnel(s.f0, nv));
  let c = lum(s.color) * (1.0 - s.metal) * (1.0 - f);
  return clamp(f / max(f + c, 1e-4), 0.12, 1.0);
}
fn cosine(n: vec3f, r: vec2f) -> vec3f {
  let a = 2.0 * PI * r.x; let z = 1.0 - 2.0 * r.y; let q = sqrt(max(0.0, 1.0 - z * z));
  return normalize(n * 1.0001 + vec3f(q * cos(a), q * sin(a), z));
}
fn sampleDir(s: Surf, v: vec3f, k: vec2f, r: vec2f) -> vec3f {
  if (k.y < s.leaf) { return -cosine(s.n, r); }
  let nv = max(dot(s.n, v), 1e-3);
  if (k.x >= lobe(s, nv)) { return cosine(s.n, r); }
  let b = cross(s.n, s.t);
  let w = normalize(vec3f(dot(v, s.t) * s.ax, dot(v, b) * s.ay, nv));
  let a = 2.0 * PI * r.x; let z = (1.0 - r.y) * (1.0 + w.z) - w.z;
  let q = sqrt(clamp(1.0 - z * z, 0.0, 1.0));
  let c = vec3f(q * cos(a), q * sin(a), z) + w;
  let h = normalize(s.t * (c.x * s.ax) + b * (c.y * s.ay) + s.n * max(c.z, 1e-5));
  return reflect(-v, h);
}

/* ----- Lights ----- */
fn crosses(l: Light, p: vec3f, d: vec3f) -> f32 {
  let c = dot(d, l.n);
  let t = dot(l.pos - p, l.n) / select(c, 1e-6, abs(c) < 1e-6);
  if (t <= 0.0) { return -1.0; }
  let q = p + d * t - l.pos;
  let x = dot(q, l.u) / dot(l.u, l.u); let y = dot(q, l.v) / dot(l.v, l.v);
  let out = select(max(abs(x), abs(y)), sqrt(x * x + y * y), l.kind == 1.0);
  return select(-1.0, t, out <= 1.0);
}
/* roughly how much light i gives to a surface at p that faces n */
fn guess(i: u32, p: vec3f, n: vec3f, leaf: f32) -> f32 {
  let l = lights[i];
  let q = l.pos - p; let d2 = dot(q, q); let d = sqrt(d2);
  let r = sqrt(l.area) * 0.75;
  let e = -dot(q, l.n) / d;
  let c = dot(q, n) / d;
  if (dot(q, l.n) >= 0.0) { return 0.0; }
  let face = clamp((c + r / d) / (1.0 + r / d), 0.0, 1.0);
  return l.power * l.area * max(e, 0.05) * max(face, leaf * 0.5) / (d2 + l.area);
}
fn guessSun(p: vec3f, n: vec3f, leaf: f32) -> f32 {
  let c = max(dot(n, F.sun.xyz), leaf * 0.5);
  if (F.sunLight.w <= 0.0 || c <= 0.0) { return 0.0; }
  if (F.sky.w == 1.0) {
    var through = false;
    for (var i = 0u; i < u32(F.lens.w); i++) {
      if (lights[i].kind == 2.0 && crosses(lights[i], p, F.sun.xyz) > 0.0) { through = true; break; }
    }
    if (!through) { return 0.0; }
  }
  return lum(F.sunLight.rgb) * c * 0.32;
}
fn guessAll(p: vec3f, n: vec3f, leaf: f32) -> f32 {
  var s = guessSun(p, n, leaf);
  for (var i = 0u; i < u32(F.lens.w); i++) { s += guess(i, p, n, leaf); }
  return s;
}
/* light that reaches s directly, from one light picked by its guess */
fn direct(s: Surf, v: vec3f, a: vec2f, r: vec2f) -> vec3f {
  let n = u32(F.lens.w);
  let sunny = guessSun(s.p, s.n, s.leaf);
  var w: array<f32, ${LIGHTS}>;
  var all = sunny;
  for (var i = 0u; i < n; i++) { w[i] = guess(i, s.p, s.n, s.leaf); all += w[i]; }
  if (all <= 0.0) { return vec3f(0.0); }
  var x = a.x * all;
  var l: vec3f; var c: vec3f; var far = FAR; var soft = false;
  if (x < sunny) {
    let q = 2.0 * PI * r.x; let k = F.sun.w * sqrt(r.y);
    let t = normalize(cross(F.sun.xyz, vec3f(0.31, 0.2, 0.93)));
    l = normalize(F.sun.xyz + k * (cos(q) * t + sin(q) * cross(F.sun.xyz, t)));
    let f = reflectance(s, v, l);
    c = f.rgb * F.sunLight.rgb * (all / sunny);
  } else {
    x -= sunny;
    var i = 0u;
    for (; i + 1u < n; i++) { if (x < w[i]) { break; } x -= w[i]; }
    if (w[i] <= 0.0) { return vec3f(0.0); }
    let li = lights[i];
    var o = r * 2.0 - 1.0;
    if (li.kind == 1.0) { let q = 2.0 * PI * r.x; o = sqrt(r.y) * vec2f(cos(q), sin(q)); }
    let q = li.pos + li.u * o.x + li.v * o.y - s.p;
    let d2 = dot(q, q);
    far = sqrt(d2);
    l = q / far;
    let e = -dot(l, li.n);
    if (e <= 0.0) { return vec3f(0.0); }
    let pdf = w[i] / all * d2 / (e * li.area);
    let f = reflectance(s, v, l);
    var give = li.color;
    soft = li.kind == 3.0;
    if (li.kind == 2.0) { give = daylight(l); far = FAR; }
    /* a soft light has no shape that a shiny surface could show */
    c = f.rgb * give / pdf * select(pdf / (pdf + f.w), 1.0, soft);
  }
  if (max(c.x, max(c.y, c.z)) <= 0.0 || dot(l, s.g) * dot(l, s.n) <= 0.0) { return vec3f(0.0); }
  let side = select(-s.g, s.g, dot(l, s.g) > 0.0);
  if (trace(s.p + side * 0.004, l, far - 0.02, true)) { return vec3f(0.0); }
  return c;
}

/* ----- One ray from the camera ----- */
struct Pixel { c: vec3f, a: vec3f, n: vec3f }
fn follow(px: vec2u) -> Pixel {
  var out: Pixel;
  /* a soft pixel edge, like a lens: a little wider than one pixel */
  let j = rnd();
  let g = vec2f(sqrt(-0.42 * log(1.0 - j.x * 0.9995)), 2.0 * PI * j.y);
  let at = (vec2f(px) + 0.5 + g.x * vec2f(cos(g.y), sin(g.y))) / vec2f(F.size);
  let q = F.inv * vec4f(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.5, 1.0);
  var o = F.eye.xyz;
  var d = normalize(q.xyz / q.w - o);
  let lens = rnd();
  if (F.lens.x > 0.0) {
    let to = o + d * (F.lens.y / dot(d, F.ahead.xyz));
    let r = F.lens.x * sqrt(lens.x); let a = 2.0 * PI * lens.y;
    o += F.right.xyz * (r * cos(a)) + F.up.xyz * (r * sin(a));
    d = normalize(to - o);
  }
  var thr = vec3f(1.0);
  var pdf = -1.0;        // how likely the last bounce was; below 0: seen directly
  var from_ = o; var fromN = d; var leaf = 0.0;
  var width = 0.0; var cone = F.eye.w;
  var blur = 0.0;        // shiny things seen in dull ones may be drawn duller
  var first = true;
  var view = vec3f(1.0); // what the mirrors on the way to the first dull surface leave
  var depth = 0u;
  let inside = F.sky.w == 1.0;
  for (var k = 0u; k < 24u; k++) {
    let found = trace(o, d, FAR, false);
    if (!found) {
      var c: vec3f;
      if (pdf < 0.0 && F.back.w > 0.0) { c = F.back.rgb / F.ev.rgb; } // a plain colour stays that colour
      else if (pdf < 0.0) { c = sky(d) * (F.ahead.w * 4.6 / F.ev.g); } else { c = daylight(d); }
      if (pdf >= 0.0 && inside) {
        for (var i = 0u; i < u32(F.lens.w); i++) {
          let l = lights[i];
          if (l.kind != 2.0) { continue; }
          let t = crosses(l, from_, d);
          if (t > 0.0 && dot(d, l.n) < 0.0) {
            let p = guess(i, from_, fromN, leaf) / max(guessAll(from_, fromN, leaf), 1e-9) * t * t / (-dot(d, l.n) * l.area);
            c *= pdf / (pdf + p);
            break;
          }
        }
      }
      if (first) { out.a = view; out.n = vec3f(0.5); }
      out.c += limit(thr * c, depth);
      break;
    }
    let i = hitTri; let t = hitT; let uv = hitUV;
    let v0 = tris[i * 3u]; let e1 = tris[i * 3u + 1u].xyz; let e2 = tris[i * 3u + 2u].xyz;
    let m = mats[bitcast<u32>(v0.w)];
    let i0 = info[i * 3u]; let i1 = info[i * 3u + 1u]; let i2 = info[i * 3u + 2u];
    width += t * cone;
    var geo = normalize(cross(e1, e2));
    if (dot(geo, d) > 0.0) { geo = -geo; }
    let p = v0.xyz + e1 * uv.x + e2 * uv.y;
    if ((m.flags & 8u) != 0u) {
      /* the user's picture, standing behind the window. Light in the room does not come from it. */
      if (pdf >= 0.0 || dot(cross(e1, e2), d) >= 0.0) { o = p - geo * 0.004; continue; }
      let e = -dot(d, geo);
      let c = beyond(e1, e2, (d / max(e, 1e-3) + geo) * m.spread);
      let a = i1.xy * (1.0 - uv.x - uv.y) + i1.zw * uv.x + i2.xy * uv.y + (i1.zw - i1.xy) * c.x + (i2.xy - i1.xy) * c.y;
      /* beyond its edges the picture goes on as in a mirror */
      let b = clamp(1.0 - abs(fract(a * 0.5) * 2.0 - 1.0), vec2f(0.001), vec2f(0.999));
      let s = tex(m.tex.x, b, i0.w, width + cone * m.spread / max(e, 1e-3)).rgb;
      /* the noise filter keeps what it finds in the directions, and the exposure ignores this pixel */
      if (first) { out.a = view; out.n = s; }
      out.c += limit(thr * s * m.emit / F.ev.rgb, depth);
      break;
    }
    if ((m.flags & 1u) != 0u) {
      /* a pane: a little mirror, the rest goes straight on */
      let c = fresnel(vec3f(0.08), -dot(d, geo)).x;
      let r = rnd();
      if (r.x < c && depth < F.bounces) {
        d = reflect(d, geo);
        o = p + geo * 0.004;
        pdf = select(1e9, -1.0, pdf < 0.0);
        depth += 1u;
      } else { o = p - geo * 0.004; thr *= m.color; }
      continue;
    }
    if (m.light != 0.0 || max(m.emit.x, max(m.emit.y, m.emit.z)) > 0.0) {
      var w = 1.0;
      if (m.light > 0.0 && pdf >= 0.0) {
        let li = lights[u32(m.light) - 1u];
        let e = -dot(d, li.n);
        if (e > 0.0) {
          let q = guess(u32(m.light) - 1u, from_, fromN, leaf) / max(guessAll(from_, fromN, leaf), 1e-9) * t * t / (e * li.area);
          w = pdf / (pdf + q);
        }
      }
      /* a bulb that direct() does not know: only seen, not found by chance */
      if (m.light < 0.0 && blur > 0.15) { w = 0.0; }
      if (first && m.light != 0.0) { out.a = view; out.n = geo * 0.5 + 0.5; }
      out.c += limit(thr * m.emit * w, depth);
      /* a ceiling that gives back a little light is still a surface */
      if (m.light != 0.0 || max(m.color.x, max(m.color.y, m.color.z)) <= 0.0) { break; }
    }
    var s: Surf;
    s.p = p; s.g = geo;
    let place = i1.xy * (1.0 - uv.x - uv.y) + i1.zw * uv.x + i2.xy * uv.y;
    var n = unitOr(unpackDir(bitcast<u32>(i0.x)) * (1.0 - uv.x - uv.y) + unpackDir(bitcast<u32>(i0.y)) * uv.x + unpackDir(bitcast<u32>(i0.z)) * uv.y, geo);
    if (dot(n, geo) < 0.0) { n = -n; }
    s.color = m.color; s.metal = m.metal;
    var rough = m.rough;
    if (m.tex.x != 0u) { s.color *= tex(m.tex.x, place, i0.w, width).rgb; }
    if (m.tex.z != 0u) { let r = tex(m.tex.z, place, i0.w, width); rough *= r.g; s.metal *= select(r.b, 1.0, m.metal == 0.0); }
    /* directions in which the texture runs */
    let du = i1.zw - i1.xy; let dv = i2.xy - i1.xy;
    let turn = select(-1.0, 1.0, du.x * dv.y - dv.x * du.y >= 0.0);
    var tu = (e1 * dv.y - e2 * du.y) * turn;
    tu = tu - n * dot(tu, n);
    if (dot(tu, tu) < 1e-12) { tu = cross(n, select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 1.0, 0.0), abs(n.x) > 0.6)); }
    tu = normalize(tu);
    if (m.tex.y != 0u && m.bump > 0.0) {
      let x = tex(m.tex.y, place, i0.w, width).xyz * 2.0 - 1.0;
      let tv = unitOr((e2 * du.x - e1 * dv.x) * turn, cross(n, tu));
      n = unitOr(tu * (x.x * m.bump) + tv * (x.y * m.bump) + n * max(x.z, 0.05), n);
    }
    /* a normal that looks away from the viewer would turn black */
    let v = -d;
    let nv = dot(n, v);
    if (nv < 0.02) { n = unitOr(n + v * (0.02 - nv), geo); }
    s.n = n;
    s.t = unitOr(tu - n * dot(tu, n), unitOr(cross(n, vec3f(0.31, 0.2, 0.93)), vec3f(1.0, 0.0, 0.0)));
    if (rough < 0.05 && s.metal > 0.9 && pdf < 0.0) {
      /* a mirror: what it shows is seen as sharply as the rest */
      if (depth >= F.bounces) { break; }
      let f = fresnel(s.color, dot(n, v));
      thr *= f; view *= f;
      d = reflect(d, n);
      o = p + geo * 0.004;
      depth += 1u;
      continue;
    }
    rough = max(rough, blur);
    let al = max(rough * rough, 0.0012);
    if ((m.flags & 4u) != 0u) { s.ax = al * 0.45; s.ay = min(al * 2.2, 1.0); } else { s.ax = al; s.ay = al; }
    s.f0 = mix(vec3f(m.shine), s.color, s.metal);
    s.leaf = select(0.0, m.spread, (m.flags & 2u) != 0u);
    if (first) {
      out.a = s.color * view;
      out.n = n * 0.5 + 0.5;
      first = false;
    }
    let a = rnd(); let b = rnd();
    out.c += limit(thr * direct(s, v, a, b), depth);
    if (depth >= F.bounces) { break; }
    let c = rnd(); let e = rnd();
    d = sampleDir(s, v, c, e);
    let f = reflectance(s, v, d);
    let len = dot(d, d);
    if (!(f.w > 1e-7 && f.w < 1e12 && len > 0.9 && len < 1.1 && dot(d, geo) * dot(d, n) > 0.0)) { break; }
    thr *= f.rgb / f.w;
    pdf = f.w;
    from_ = p; fromN = n; leaf = s.leaf;
    o = p + select(-geo, geo, dot(d, geo) > 0.0) * 0.004;
    /* a wide bounce sees the world less sharply */
    let wide = min(1.0, 0.35 / sqrt(max(f.w, 0.05)));
    cone = max(cone, wide * 0.35);
    blur = max(blur, min(0.5, wide * 0.5));
    depth += 1u;
    if (depth > 2u) {
      let keep = clamp(max(thr.x, max(thr.y, thr.z)), 0.05, 0.95);
      let r = rnd();
      if (r.x > keep) { break; }
      thr /= keep;
    }
  }
  return out;
}
/* a way along a triangle, in parts of its two sides */
fn beyond(e1: vec3f, e2: vec3f, w: vec3f) -> vec2f {
  let a = dot(e1, e1); let b = dot(e1, e2); let c = dot(e2, e2);
  let x = dot(w, e1); let y = dot(w, e2);
  return vec2f(x * c - y * b, y * a - x * b) / (a * c - b * b);
}
fn limit(c: vec3f, depth: u32) -> vec3f {
  let l = lum(c * F.ev.rgb);
  if (!(l < 1e9)) { return vec3f(0.0); }
  let m = select(F.ev.w, 60.0, depth == 0u);
  return c * min(1.0, m / max(l, 1e-6));
}
@compute @workgroup_size(8, 8)
fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_id) id: vec3u) {
  let b = blocks[S.first + wg.x];
  let px = vec2u(b & 0xffffu, b >> 16u) * 8u + id.xy;
  if (px.x >= F.size.x || px.y >= F.size.y) { return; }
  let at = px.y * F.size.x + px.x;
  var c = sumC[at]; var a = sumA[at]; var n = sumN[at];
  for (var k = 0u; k < S.count; k++) {
    index = u32(a.w);
    seed = mix32(at ^ (S.seed * 0x9e3779b9u));
    let r = follow(px);
    let l = lum(r.c * F.ev.rgb);
    let t = l / (1.0 + l);
    c += vec4f(r.c, t * t); a += vec4f(r.a, 1.0); n += vec4f(r.n, t);
  }
  sumC[at] = c; sumA[at] = a; sumN[at] = n;
}`;

/* Per block of 8 x 8 pixels: how far the average may still be off, as the eye sees it */
export const JUDGE = /* wgsl */ `${COMMON}
@group(0) @binding(1) var<storage, read> sumC: array<vec4f>;
@group(0) @binding(2) var<storage, read> sumA: array<vec4f>;
@group(0) @binding(3) var<storage, read> sumN: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> error: array<f32>;
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let wide = (F.size.x + 7u) / 8u;
  var e = 0.0; var k = 0.0;
  for (var y = 0u; y < 8u; y++) { for (var x = 0u; x < 8u; x++) {
    let p = id.xy * 8u + vec2u(x, y);
    if (p.x >= F.size.x || p.y >= F.size.y) { continue; }
    let at = p.y * F.size.x + p.x;
    let n = max(sumA[at].w, 1.0);
    let m = sumN[at].w / n;
    let v = max(sumC[at].w / n - m * m, 0.0) / n;
    e += v; k += 1.0;
  } }
  if (id.x < wide && k > 0.0) { error[id.y * wide + id.x] = sqrt(e / k); }
}`;

/* Averages for the noise filter: exposed light, colour and direction of the surfaces */
export const RESOLVE = /* wgsl */ `${COMMON}
@group(0) @binding(1) var<storage, read> sumC: array<vec4f>;
@group(0) @binding(2) var<storage, read> sumA: array<vec4f>;
@group(0) @binding(3) var<storage, read> sumN: array<vec4f>;
@group(0) @binding(4) var outC: texture_storage_2d<rgba16float, write>;
@group(0) @binding(5) var outA: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(6) var outN: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= F.size.x || id.y >= F.size.y) { return; }
  let at = id.y * F.size.x + id.x;
  let k = 1.0 / max(sumA[at].w, 1.0);
  textureStore(outC, id.xy, vec4f(min(sumC[at].rgb * k * F.ev.rgb, vec3f(24.0)), 1.0));
  textureStore(outA, id.xy, vec4f(sumA[at].rgb * k, 1.0));
  textureStore(outN, id.xy, vec4f(sumN[at].rgb * k, 1.0));
}`;

/* A small copy of the light and of the colours, to measure the exposure */
export const METER = /* wgsl */ `${COMMON}
@group(0) @binding(1) var<storage, read> sumC: array<vec4f>;
@group(0) @binding(2) var<storage, read> sumA: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> grid: array<vec4f>;
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= 160u || id.y >= 96u) { return; }
  let p = vec2u((vec2f(id.xy) + 0.5) / vec2f(160.0, 96.0) * vec2f(F.size));
  let at = p.y * F.size.x + p.x;
  let k = 1.0 / max(sumA[at].w, 1.0);
  let g = (id.y * 160u + id.x) * 2u;
  grid[g] = vec4f(sumC[at].rgb * k, 0.0);
  grid[g + 1u] = vec4f(sumA[at].rgb * k, 0.0);
}`;

const SCREEN = /* wgsl */ `
struct V { @builtin(position) p: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V {
  let q = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return V(vec4f(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0), q);
}`;

/* Makes the smaller copies of a texture */
export const SMALLER = /* wgsl */ `${SCREEN}
@group(0) @binding(0) var map: texture_2d<f32>;
@group(0) @binding(1) var linear: sampler;
@fragment fn fs(v: V) -> @location(0) vec4f { return textureSampleLevel(map, linear, v.uv, 0.0); }`;

/* The glow around bright light: a wide blur of the picture, first across, then down */
export const GLOW = /* wgsl */ `${SCREEN}
struct Blur { step: vec2f, cut: f32, spare: f32 }
@group(0) @binding(0) var map: texture_2d<f32>;
@group(0) @binding(1) var linear: sampler;
@group(0) @binding(2) var<uniform> B: Blur;
@fragment fn fs(v: V) -> @location(0) vec4f {
  var s = vec3f(0.0); var w = 0.0;
  for (var i = -14; i <= 14; i++) {
    let k = exp(-f32(i * i) / 70.0);
    s += min(textureSampleLevel(map, linear, v.uv + B.step * f32(i), 0.0).rgb, vec3f(B.cut)) * k;
    w += k;
  }
  return vec4f(s / w, 1.0);
}`;
/* Copies the filtered light, which is a list of numbers, into a picture */
export const UNLIST = /* wgsl */ `${SCREEN}
struct Size { w: u32, h: u32, a: u32, b: u32 }
@group(0) @binding(0) var<storage, read> list: array<vec4f>;
@group(0) @binding(1) var<uniform> Z: Size;
@fragment fn fs(v: V) -> @location(0) vec4f {
  let p = vec2u(v.p.xy);
  return vec4f(max(list[p.y * Z.w + p.x].rgb, vec3f(0.0)), 1.0);
}`;
