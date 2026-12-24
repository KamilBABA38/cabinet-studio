/* The small programs that calculate the light for the page of a customer, in the language of WebGL 2,
   which phones without WebGPU have as well. The formulas are those of the photo engine
   (photo/shader.js); a surface remembers the light it gets, so one bounce per ray is enough.
   Light is kept as the brightness that a white wall would have there. */

const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
const float PI = 3.14159265;
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec4 at(sampler2D t, int i) { int w = textureSize(t, 0).x; return texelFetch(t, ivec2(i % w, i / w), 0); }
`;
/* Tiles of charts, see charts.js: 6 points of a picture each */
export const TILES = /* glsl */ `
${COMMON}
uniform sampler2D tiles; uniform vec2 size; uniform int base;
flat out vec4 chart; flat out vec4 o; flat out vec3 du, dv, n;
void main() {
  int i = (gl_InstanceID + base) * 6;
  vec4 r = at(tiles, i);
  chart = at(tiles, i + 1); o = at(tiles, i + 2);
  du = at(tiles, i + 3).xyz; dv = at(tiles, i + 4).xyz; n = at(tiles, i + 5).xyz;
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = vec4((r.xy + r.zw * q) / size * 2. - 1., 0., 1.);
}`;

/* The sky as it is kept in media/sky.webp */
export const SKY = /* glsl */ `
vec3 heaven(sampler2D t, vec3 d, float lod) {
  vec2 uv = vec2(atan(d.z, d.x) / (2. * PI) + .5, .5 - asin(clamp(d.y, -1., 1.)) / PI);
  vec3 c = textureLod(t, uv, lod).rgb;
  return c * c * 12. * 3.2;
}`;

const TRACE = /* glsl */ `
${COMMON}
flat in vec4 chart; flat in vec4 o; flat in vec3 du, dv, n;
out vec4 result;
uniform sampler2D nodes, tris, lamps, sky, light;
uniform int count, turn, SPP;
uniform vec3 sun, sunLight, plain;   // plain: what is around a room without a ceiling, or -1
${SKY}
vec3 daylight(vec3 d) {
  if (plain.x >= 0.) return plain;
  vec3 c = heaven(sky, d, 4.); return mix(c, vec3(lum(c)), .6);
}
float hitT; int hitI; vec2 hitUV;
/* what a ray hits first, or, with any, whether something is in the way */
bool trace(vec3 a, vec3 d, float far, bool any) {
  vec3 inv = 1. / mix(d, vec3(1e-7), lessThan(abs(d), vec3(1e-7)));
  int stack[32]; int top = 0; int node = 0;
  hitT = far; hitI = -1;
  for (int guard = 0; guard < 4096; guard++) {
    if (node < 0) {
      int leaf = -node - 1, first = leaf >> 2, last = first + (leaf & 3);
      for (int i = first; i <= last; i++) {
        vec3 v = at(tris, i * 5).xyz, e1 = at(tris, i * 5 + 1).xyz, e2 = at(tris, i * 5 + 2).xyz;
        vec3 p = cross(d, e2); float k = 1. / dot(e1, p);
        vec3 s = a - v; float u = dot(s, p) * k;
        vec3 q = cross(s, e1); float w = dot(d, q) * k, t = dot(e2, q) * k;
        if (u >= 0. && w >= 0. && u + w <= 1. && t > 0. && t < hitT) {
          hitT = t; hitI = i; hitUV = vec2(u, w);
          if (any) return true;
        }
      }
      if (top == 0) break;
      node = stack[--top];
      continue;
    }
    vec4 n0 = at(nodes, node * 4), n1 = at(nodes, node * 4 + 1), n2 = at(nodes, node * 4 + 2), n3 = at(nodes, node * 4 + 3);
    vec3 a0 = (n0.xyz - a) * inv, b0 = (n1.xyz - a) * inv, a1 = (n2.xyz - a) * inv, b1 = (n3.xyz - a) * inv;
    vec3 l0 = min(a0, b0), h0 = max(a0, b0), l1 = min(a1, b1), h1 = max(a1, b1);
    float i0 = max(max(l0.x, l0.y), max(l0.z, 0.)), i1 = max(max(l1.x, l1.y), max(l1.z, 0.));
    bool y0 = i0 <= min(min(h0.x, h0.y), min(h0.z, hitT)) * 1.0000004;
    bool y1 = i1 <= min(min(h1.x, h1.y), min(h1.z, hitT)) * 1.0000004;
    int r0 = int(n0.w), r1 = int(n1.w);
    if (y0 && y1) {
      bool swap = i1 < i0;
      if (top < 32) stack[top++] = swap ? r0 : r1;
      node = swap ? r1 : r0;
    } else if (y0) node = r0;
    else if (y1) node = r1;
    else { if (top == 0) break; node = stack[--top]; }
  }
  return hitI >= 0;
}
/* The ray starts inside something: this dot cannot be seen, as behind the frame of a door */
bool buried(vec3 d) {
  if (hitT < .05) return true;
  vec3 g = cross(at(tris, hitI * 5 + 1).xyz, at(tris, hitI * 5 + 2).xyz);
  return dot(g, d) > 0. && (int(at(tris, hitI * 5 + 4).z) & 1) == 0;
}
/* Even random numbers: every dot starts elsewhere in the same even row */
uint mixed(uint x) { x ^= x >> 16u; x *= 0x21f0aaadu; x ^= x >> 15u; x *= 0x735a2d97u; return x ^ (x >> 15u); }
vec3 from3, pick;
void begin() {
  uint h = mixed(uint(gl_FragCoord.x) + uint(gl_FragCoord.y) * 8192u), g = mixed(h + 1u), f = mixed(g + 2u);
  from3 = vec3(h >> 8u, g >> 8u, f >> 8u) / 16777216.;
}
vec3 even(int k, float more) { return fract(from3 + more + float(k) * vec3(.8191725134, .6710436067, .5497004779)); }
/* a place on the surface under this dot; false: the chart is empty here */
bool place(vec3 r, out vec3 p) {
  /* not quite up to the edge, where another wall may stand */
  vec2 e = min(vec2(.06) / max(vec2(length(du), length(dv)), vec2(1e-3)), .4 * (chart.zw - 1.));
  vec2 q = clamp(gl_FragCoord.xy - chart.xy - 1. + r.xy, e, chart.zw - 1. - e);
  p = o.xyz + du * q.x + dv * q.y;
  if (o.w == 0. && !trace(p + n * .3, -n, .8, true)) return false;
  p += n * (chart.z * chart.w == 1. ? .12 : .02);
  return true;
}
struct Lamp { vec3 pos; float kind; vec3 u; float area; vec3 v; float power; vec3 n; vec3 color; };
Lamp lamp(int i) {
  vec4 a = at(lamps, i * 5), b = at(lamps, i * 5 + 1), c = at(lamps, i * 5 + 2);
  return Lamp(a.xyz, a.w, b.xyz, b.w, c.xyz, c.w, at(lamps, i * 5 + 3).xyz, at(lamps, i * 5 + 4).xyz);
}
bool crosses(Lamp l, vec3 p, vec3 d) {
  float c = dot(d, l.n);
  if (abs(c) < 1e-6) return false;
  float t = dot(l.pos - p, l.n) / c;
  vec3 q = p + d * t - l.pos;
  return t > 0. && max(abs(dot(q, l.u) / dot(l.u, l.u)), abs(dot(q, l.v) / dot(l.v, l.v))) <= 1.;
}
`;

/* Light straight from lamps, windows and the sun */
export const DIRECT = /* glsl */ `${TRACE}
float guess(Lamp l, vec3 p) {
  vec3 q = l.pos - p; float d2 = dot(q, q), d = sqrt(d2), r = sqrt(l.area) * .75, e = -dot(q, l.n) / d, c = dot(q, n) / d;
  if (e <= 0.) return 0.;
  return l.power * l.area * max(e, .05) * clamp((c + r / d) / (1. + r / d), 0., 1.) / (d2 + l.area);
}
void main() {
  begin();
  vec4 sum = vec4(0.);
  float w[64];
  for (int s = 0; s < SPP; s++) {
    int k = turn * SPP + s;
    vec3 p, r = even(k, 0.), a = even(k, .37);
    if (!place(a, p)) continue;
    float all = 0., sunny = 0.;
    for (int i = 0; i < count; i++) {
      Lamp l = lamp(i);
      w[i] = guess(l, p); all += w[i];
      if (l.kind == 2. && sunny == 0. && dot(n, sun) > 0. && crosses(l, p, sun)) sunny = lum(sunLight) * dot(n, sun) * .32;
    }
    all += sunny;
    if (all <= 0.) { sum.a += 1.; continue; }
    float x = a.z * all, far = 1e5;
    vec3 d, c;
    if (x < sunny) {
      float q = 2. * PI * r.x, m = .022 * sqrt(r.y);
      vec3 t = normalize(cross(sun, vec3(.31, .2, .93)));
      d = normalize(sun + m * (cos(q) * t + sin(q) * cross(sun, t)));
      c = sunLight * max(dot(n, d), 0.) / PI * all / sunny;
    } else {
      x -= sunny;
      int i = 0;
      for (; i + 1 < count; i++) { if (x < w[i]) break; x -= w[i]; }
      Lamp l = lamp(i);
      vec2 q = r.xy * 2. - 1.;
      if (l.kind == 1.) { float b = 2. * PI * r.x; q = sqrt(r.y) * vec2(cos(b), sin(b)); }
      vec3 to = l.pos + l.u * q.x + l.v * q.y - p;
      float d2 = dot(to, to), e; far = sqrt(d2); d = to / far; e = -dot(d, l.n);
      float near = max(dot(n, d), 0.) * max(e, 0.) * l.area / d2 / PI;
      c = (l.kind == 2. ? daylight(d) : l.color) * near * all / max(w[i], 1e-9);
      far = l.kind == 2. ? 1e5 : far - .1;
    }
    if (max(c.x, max(c.y, c.z)) <= 0.) { sum.a += 1.; continue; }
    if (trace(p, d, far, false)) { if (!buried(d)) sum.a += 1.; }
    else sum += vec4(min(c, vec3(60.)), 1.);
  }
  result = sum / float(SPP);
}`;

/* Light from everything around that is lit itself */
export const BOUNCE = /* glsl */ `${TRACE}
void main() {
  begin();
  vec4 sum = vec4(0.);
  for (int s = 0; s < SPP; s++) {
    int k = turn * SPP + s;
    vec3 p, r = even(k, .71), a = even(k, .13);
    if (!place(a, p)) continue;
    float b = 2. * PI * r.x, z = 1. - 2. * r.y, q = sqrt(max(0., 1. - z * z));
    vec3 d = normalize(n * 1.0001 + vec3(q * cos(b), q * sin(b), z));
    if (!trace(p, d, 1e5, false)) {
      bool window = false;
      for (int i = 0; i < count && !window; i++) { Lamp l = lamp(i); window = l.kind == 2. && crosses(l, p, d); }
      sum += vec4(window ? vec3(0.) : daylight(d), 1.);
      continue;
    }
    if (buried(d)) continue;
    vec4 t0 = at(tris, hitI * 5), t1 = at(tris, hitI * 5 + 1), t2 = at(tris, hitI * 5 + 2);
    vec4 u = at(tris, hitI * 5 + 3), f = at(tris, hitI * 5 + 4);
    float g = 1. - hitUV.x - hitUV.y;
    vec3 c = (int(f.z) & 2) != 0
      ? textureLod(light, u.xy, 0.).rgb * g + textureLod(light, u.zw, 0.).rgb * hitUV.x + textureLod(light, f.xy, 0.).rgb * hitUV.y
      : textureLod(light, u.xy * g + u.zw * hitUV.x + f.xy * hitUV.y, 0.).rgb;
    c = c * vec3(t0.w, t1.w, t2.w) * 1.05 + f.w * vec3(1., .89, .74);
    sum += vec4(min(c, vec3(20.)), 1.);
  }
  result = sum / float(SPP);
}`;

/* Both together, smoothed: over a wide part of the chart as long as few rays were followed */
export const SMOOTH = /* glsl */ `
${COMMON}
flat in vec4 chart;
out vec4 result;
uniform sampler2D direct, bounce;
uniform vec2 wide;       // how far, in dots, for either
uniform vec3 dim;        // for a dot that no ray could see
uniform float share;     // how much of the new light is shown at once
/* fewer rays than this got away */
const float HIDDEN = .5;
ivec2 near(int k, float r, float a) {
  return clamp(ivec2(gl_FragCoord.xy) + ivec2(round(vec2(cos(a), sin(a)) * r)), ivec2(chart.xy), ivec2(chart.xy + chart.zw) - 1);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 b = texelFetch(bounce, p, 0), a = texelFetch(direct, p, 0);
  bool alone = chart.z * chart.w <= 1.;
  if (b.a < HIDDEN && !alone) {
    /* behind something, such as the panel under the frame of a door or the floor under a wall: like the
       nearest dots that are not */
    a *= .001; b *= .001;
    for (int k = 1; k < 64; k++) {
      float r = sqrt(float(k) / 64.) * 8.;
      ivec2 q = near(k, r, float(k) * 2.39996);
      vec4 s = texelFetch(bounce, q, 0); float w = s.a < HIDDEN ? 0. : 1. / (1. + r * r * r);
      b += s * w; a += texelFetch(direct, q, 0) * w;
    }
  } else if (!alone)
    for (int k = 1; k < 24; k++) {
      float r = sqrt(float(k) / 24.), g = exp(-2. * r * r), x = float(k) * 2.39996;
      ivec2 q = near(k, r * wide.y, x);
      vec4 s = texelFetch(bounce, q, 0);
      if (s.a >= HIDDEN) b += s * g;
      q = near(k, r * wide.x, x);
      if (texelFetch(bounce, q, 0).a >= HIDDEN) a += texelFetch(direct, q, 0) * g;
    }
  vec3 c = b.a > .00001 ? a.rgb / max(a.a, .00001) + b.rgb / b.a : dim;
  result = vec4(c, share);
}`;
