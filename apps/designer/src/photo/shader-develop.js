/* Develops the light into a photo: film curve, a little glow and darker corners. The older engine has
   the same steps in view3d.js (DEV); keep them alike. */
export const DEVELOP = /* wgsl */ `
struct V { @builtin(position) p: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V {
  let q = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return V(vec4f(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0), q);
}
@group(0) @binding(0) var map: texture_2d<f32>;
@group(0) @binding(1) var glow: texture_2d<f32>;
@group(0) @binding(2) var linear: sampler;
@group(0) @binding(3) var<uniform> K: vec4f;
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
/* straight up to 0.55, then bending like film, so that white doors in the sun keep their detail */
fn bend(x: vec3f) -> vec3f {
  let k = 0.55;
  let t = max(x - k, vec3f(0.0)) / (1.0 - k);
  return min(min(x, vec3f(k)) + (1.0 - k) * t * (1.0 + t / 40.0) / (1.0 + t), vec3f(1.0));
}
fn curve(c: vec3f) -> vec3f {
  let l = lum(c);
  /* half per colour, half on brightness: the first alone changes hues, the second burns out hard */
  return mix(bend(c), min(c * (bend(vec3f(l)).x / max(l, 1e-4)), vec3f(1.0)), 0.5);
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  var c = textureLoad(map, vec2u(v.p.xy), 0).rgb;
  c = mix(c, textureSampleLevel(glow, linear, v.uv, 0.0).rgb, K.x);
  c = curve(max(c, vec3f(0.0)));
  c = select(1.055 * pow(max(c, vec3f(1e-6)), vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c < vec3f(0.0031308));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.12);
  let d = v.uv - 0.5;
  c *= 1.0 - dot(d, d) * 0.2;
  return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0);
}`;
