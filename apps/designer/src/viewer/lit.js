/* The live picture on the page of a customer: the kitchen with the details of a photo, in the light that
   light.js calculated, with reflections of the room and the film curve of the photos. It takes all
   shapes and materials from view3d.js, so whatever is added there shows up here by itself. */
import * as T from 'three';
import { KEY, meter } from '../photo/develop.js';
import { shape } from './charts.js';
import { Light, PROGRAMS } from './light.js';
import { SKY } from './shaders.js';
import CutWorker from './worker.js?worker&inline';

const HEAD = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
#define texture2D texture
`;
const VERTEX = /* glsl */ `${HEAD}
in vec3 position; in vec4 facing; in vec2 uv, spot;
uniform mat4 projectionMatrix, viewMatrix;
uniform sampler2D light;
#define varying out
varying vec3 vP, vN, vE; varying vec2 vUv, vSpot; varying float vPoint;
void main() {
  vP = position; vN = facing.xyz; vUv = uv; vSpot = spot;
  /* small things have the light of the points next to their corners */
  vPoint = facing.w > .5 ? 1. : 0.;
  vE = vPoint > .5 ? textureLod(light, spot, 0.).rgb : vec3(0.);
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}`;
/* The same film curve as photo/shader-develop.js, with the darker corners */
const FILM = /* glsl */ `
uniform vec3 ev; uniform vec2 screen;
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec3 bend(vec3 x) { vec3 t = max(x - .55, 0.) / .45; return min(min(x, vec3(.55)) + .45 * t * (1. + t / 40.) / (1. + t), vec3(1.)); }
vec3 film(vec3 c) {
  c = max(c, 0.) * ev;
  float l = lum(c);
  c = mix(bend(c), min(c * (bend(vec3(l)).x / max(l, 1e-4)), vec3(1.)), .5);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-6)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  c = mix(c, c * c * (3. - 2. * c), .12);
  vec2 d = gl_FragCoord.xy / screen - .5;
  return clamp(c * (1. - dot(d, d) * .2), 0., 1.);
}`;
const FRAGMENT = /* glsl */ `${HEAD}
#define varying in
out vec4 result;
#define saturate(a) clamp(a, 0., 1.)
uniform vec3 cameraPosition;
#include <cube_uv_reflection_fragment>
${FILM}
uniform int mode;            // 0 the picture, 1 only the light, 2 what the reflections see
uniform sampler2D light;
uniform vec3 color, glow; uniform float rough, metal, bump;
uniform vec3 low, high, middle;   // the room, and where its reflections were seen from
uniform bool mirrors;
varying vec3 vP, vN, vE; varying vec2 vUv, vSpot; varying float vPoint;
#ifdef MAP
uniform sampler2D map; uniform mat3 turn;
#endif
#ifdef BUMP
uniform sampler2D bumps;
#endif
#ifdef ROUGH
uniform sampler2D roughs;
#endif
#ifdef ENVMAP_TYPE_CUBE_UV
uniform sampler2D room;
#endif
/* where a ray from here leaves the room, as seen from the place of the reflections */
vec3 inside(vec3 d) {
  vec3 far = max((high - vP) / d, (low - vP) / d);
  return vP + d * max(min(far.x, min(far.y, far.z)), 0.) - middle;
}
void main() {
  vec3 e = vPoint > .5 ? vE : texture2D(light, vSpot).rgb;
#ifdef GLASS
  e = vec3(0.);
  if (mode > 0) { result = vec4(0.); return; }
#endif
  if (mode == 1) { result = vec4(e, 1.); return; }
  vec3 c = color; float r = rough, m = metal;
#ifdef MAP
  vec2 uv = (turn * vec3(vUv, 1.)).xy;
  vec4 t = texture2D(map, uv);
#ifdef HOLES
  if (t.a < HOLES) discard;
#endif
  c *= t.rgb;
#else
  vec2 uv = vUv;
#endif
#ifdef ROUGH
  vec3 q = texture2D(roughs, uv).rgb; r *= q.g;
#ifdef METAL
  m *= q.b;
#endif
#endif
  vec3 dull = c * ((1. - m) * 1.05) * e + glow;
  if (mode == 2) { result = vec4(dull + c * m * e, 1.); return; }
  vec3 v = normalize(cameraPosition - vP), n = normalize(vN);
#ifdef BOTH
  if (!gl_FrontFacing) n = -n;
#endif
#ifdef BUMP
  vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec3 a = cross(dy, n), b = cross(n, dx), tu = a * ux.x + b * uy.x, tv = a * ux.y + b * uy.y;
  float k = max(dot(tu, tu), dot(tv, tv));
  vec3 s = texture2D(bumps, uv).xyz * 2. - 1.;
  if (k > 0.) n = normalize((tu * s.x + tv * s.y) * (bump * inversesqrt(k)) + n * max(s.z, .05));
#endif
  float nv = max(dot(n, v), .02);
  vec3 f = mix(vec3(.04), c, m), shine = e;
#ifdef ENVMAP_TYPE_CUBE_UV
  if (mirrors) {
    shine = textureCubeUV(room, inside(reflect(-v, n)), clamp(r, 0., 1.)).rgb;
#ifndef GLASS
    /* the reflections were seen from one place. What is really in front of this surface, such as an
       island, is in its light: as bright as that, and of a colour between the two */
    vec3 usual = textureCubeUV(room, inside(n), 1.).rgb;
    shine *= clamp(1.25 * lum(e) / max(lum(usual), 1e-4), .2, 1.5);
    /* steel is all reflection: a wrong colour would show, so it is nearly grey. Brass has its own. */
    float top = max(c.x, max(c.y, c.z)), steel = m * (1. - smoothstep(.1, .35, (top - min(c.x, min(c.y, c.z))) / max(top, 1e-4)));
    shine = mix(shine, vec3(lum(shine * ev)) / ev, .75 * steel);
    /* less glare from what may not be in sight */
    float l = max(lum(shine), 1e-4), most = mix(1.2, .75, steel) * lum(e);
    if (l > most) shine *= (most + (l - most) * .15) / l;
#endif
  }
#endif
  vec4 w = r * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
  float g = min(w.x * w.x, exp2(-9.28 * nv)) * w.x + w.y;
  shine *= f * (-1.04 * g + w.z) + 1.04 * g + w.w;
#ifdef GLASS
  result = vec4(film(shine) * .8, .03);
#else
  result = vec4(film(dull * (1. - f * (1. - m)) + shine), 1.);
#endif
}`;
const HEAVEN = {
  vertexShader: /* glsl */ `${HEAD}
in vec3 position; out vec3 vD; uniform mat4 projectionMatrix, viewMatrix;
void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 100., 1.); gl_Position = p.xyww; }`,
  fragmentShader: /* glsl */ `${HEAD}
out vec4 result;
#define PI 3.14159265
${SKY}
${FILM}
uniform sampler2D sky; uniform int mode; uniform vec3 plain;
in vec3 vD;
void main() {
  if (mode == 1) { result = vec4(0.); return; }
  vec3 c = heaven(sky, normalize(vD), 0.);
  /* a camera sees the garden darker than it is, as in a photo; lamps and mirrors do not */
  if (mode == 2) result = vec4(plain.x >= 0. ? plain : mix(c, vec3(lum(c)), .6), 1.);
  else result = vec4(film(c * 1.38 / ev.g), 1.);
}`,
};

/* Lays the picture so far over a new one */
const AVERAGE = {
  vertexShader: /* glsl */ `${HEAD}
in vec3 position; void main() { gl_Position = vec4(position, 1.); }`,
  fragmentShader: /* glsl */ `${HEAD}
out vec4 result; uniform sampler2D before; uniform float share;
void main() { result = vec4(texelFetch(before, ivec2(gl_FragCoord.xy), 0).rgb, share); }`,
};
/* Where in a dot the pictures of a camera that stands still are taken */
const SHIFTS = [
  [0.25, -0.17],
  [-0.38, 0.06],
  [0.06, 0.39],
  [-0.13, -0.41],
  [0.44, 0.2],
  [-0.27, 0.31],
  [0.15, -0.36],
];

/* How many dots wide each side of the reflections is, and how three.js then stores them */
const SEEN = 256,
  MIRROR = {
    ENVMAP_TYPE_CUBE_UV: '',
    CUBEUV_TEXEL_WIDTH: 1 / (3 * SEEN),
    CUBEUV_TEXEL_HEIGHT: 1 / (4 * SEEN),
    CUBEUV_MAX_MIP: `${Math.log2(SEEN)}.0`,
  };

/* The average colour of a picture, as light */
const seen = new WeakMap();
function average(t) {
  const image = t?.image;
  if (!image?.width) return [1, 1, 1];
  if (!seen.has(image)) {
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(image, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data,
      s = [0, 0, 0],
      q = new T.Color();
    for (let i = 0; i < d.length; i += 4) {
      q.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, T.SRGBColorSpace);
      [q.r, q.g, q.b].forEach((v, k) => (s[k] += v / 64));
    }
    seen.set(image, s);
  }
  return seen.get(image);
}

export class Lit {
  /* own: what view3d.js gives the page of a customer; sky: the texture of media/sky.webp;
     size and fine: the light map in dots, and dots per inch */
  constructor(own, sky, { size = [1024, 2048], fine = 1, turns = 128 } = {}) {
    Object.assign(this, { own, sky, size, fine, turns });
    this.group = new T.Group();
    this.group.matrixAutoUpdate = false;
    this.parts = new Map();
    this.made = new Map();
    this.shared = {
      light: { value: null },
      room: { value: null },
      ev: { value: new T.Vector3(1, 1, 1) },
      screen: { value: new T.Vector2(1, 1) },
      mode: { value: 0 },
      low: { value: new T.Vector3() },
      high: { value: new T.Vector3() },
      middle: { value: new T.Vector3() },
      mirrors: { value: false },
      sky: { value: sky },
      plain: { value: new T.Vector3(-1, -1, -1) },
    };
    this.heaven = new T.Mesh(
      new T.SphereGeometry(1, 24, 16),
      new T.RawShaderMaterial({
        ...HEAVEN,
        glslVersion: T.GLSL3,
        uniforms: this.shared,
        side: T.BackSide,
      }),
    );
    this.heaven.frustumCulled = false;
    this.heaven.renderOrder = 1;
    this.scene = new T.Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(this.group, this.heaven);
    this.ready = false;
    this.moved = 0;
  }
  /* room: the size of the room, {w, d, h}. Gets everything ready; the light follows step by step. */
  async open(room) {
    const { own, shared } = this;
    shared.high.value.set(room.w, room.h, room.d);
    if (!own.roofed()) shared.plain.value.copy(new T.Color('#dbe4e9'));
    this.helpers = helpers();
    const early = this.compile([own.root], true),
      { stage, light, view } = await own.furnish();
    Object.assign(this, { stage, lamps: light, view });
    /* the soft light of a photo goes where the camera goes; light that stays has none */
    this.lights = light.lights.filter((l) => l.kind !== 3);
    /* what is mirrored is seen from open floor, not from above an island */
    shared.middle.value.set(view.position.x, Math.min(50, room.h * 0.55), view.position.z);
    await Promise.all([early, this.compile([stage, light.g]), this.fill()]);
  }
  /* The graphics card translates the programs while the page goes on */
  async compile(roots, first) {
    const { own } = this,
      r = own.renderer,
      scene = new T.Scene(),
      g = new T.BufferGeometry(),
      add = (m) => scene.add(new T.Mesh(g, m));
    for (const o of roots)
      o.traverse((o) => {
        if (o.isMesh && !o.userData.view)
          for (const m of [o.material].flat()) add(this.material(m));
      });
    if (first) {
      add(this.heaven.material);
      for (const m of Object.values(PROGRAMS())) add(m);
    }
    await r.compileAsync(scene, own.camera);
  }
  /* What is drawn: every child of the kitchen, the things in it, and the lamps */
  sources() {
    const { own, stage, lamps } = this,
      cans = lamps.g.children.filter((o) => o.userData.can);
    return [
      ...own.root.children,
      ...stage.children,
      ...lamps.g.children.filter((o) => !cans.includes(o)),
      ...cans,
    ];
  }
  /* Everything from the start, in a light map that is large enough */
  async fill() {
    /* `busy`: what is shown now will be replaced */
    const run = (this.run = { busy: true }),
      list = this.sources().map((o) => [o, this.gather(o)]);
    for (;;) {
      const parts = await this.helpers(
        list.map(([, p]) => p.meshes),
        this.fine,
      );
      /* doors moved meanwhile */
      if (this.run !== run) return;
      parts.forEach((p, k) => Object.assign(p, list[k][1], { meshes: null }));
      const light = this.empty();
      if (light.add(parts)) {
        for (const p of this.parts.values()) this.drop(p);
        this.parts.clear();
        this.light?.dispose();
        this.light = light;
        list.forEach(([o], k) => this.show(o, parts[k]));
        break;
      }
      light.dispose();
      this.fine *= 0.8;
    }
    run.busy = false;
    this.shared.light.value = this.light.shown.texture;
    this.light.start([...this.light.parts], this.turns);
    this.fresh = true;
  }
  empty() {
    const { own, shared, lamps } = this;
    return new Light(own.renderer, {
      lamps: this.lights,
      sun: lamps.sun,
      sky: this.sky,
      plain: own.roofed() ? null : shared.plain.value.toArray(),
      size: this.size,
    });
  }
  /* Doors moved: [[old, new], ...] of view3d.js */
  change(pairs) {
    if (!this.lamps) return;
    const parts = pairs.map(([, o]) => {
      const q = this.gather(o);
      return Object.assign(shape(q.meshes, this.fine), q, { meshes: null });
    });
    if (!this.light || this.run.busy || !this.light.add(parts)) {
      this.fill().catch((e) => console.warn('light', e));
      return;
    }
    const gone = pairs.map(([o]) => this.parts.get(o));
    this.light.remove(gone);
    pairs.forEach(([o], k) => {
      this.drop(gone[k]);
      this.parts.delete(o);
    });
    pairs.forEach(([, o], k) => this.show(o, parts[k]));
    this.light.start(parts, this.turns);
    this.fresh = false;
  }
  drop(p) {
    for (const m of p.meshes) this.group.remove(m);
    p.meshes[0]?.geometry.dispose();
  }
  /* One cabinet, wall ...: its meshes for charts.js, sorted by material */
  gather(object) {
    const byMaterial = new Map(),
      panes = [];
    const visit = (o) => {
      if (o.isMesh && o.userData.view) panes.push(o);
      else if (o.isMesh)
        for (const [m, start, count] of Array.isArray(o.material)
          ? o.geometry.groups.map((g) => [o.material[g.materialIndex], g.start, g.count])
          : [[o.material, 0, Infinity]]) {
          if (!byMaterial.has(m)) byMaterial.set(m, []);
          byMaterial.get(m).push([o, start, count]);
        }
      for (const c of o.children) visit(c);
    };
    visit(object);
    const meshes = [],
      tones = [],
      groups = [];
    for (const [m, list] of byMaterial) {
      const known = this.own.describe(m) ?? {},
        color = m.color ? m.color.toArray() : [1, 1, 1],
        tone = known.color ?? average(m.map).map((v, k) => v * color[k]),
        flags =
          (m.side === T.DoubleSide || known.leaf ? 1 : 0) |
          (known.glass || known.light ? 4 : 0) |
          (known.emit ? 8 : 0);
      for (const [o, start, count] of list) {
        const { attributes: a, index } = o.geometry;
        tones.push(tone);
        meshes.push({
          pos: plain(a.position, 3),
          nrm: a.normal && plain(a.normal, 3),
          uv: a.uv && plain(a.uv, 2),
          idx: index?.array,
          m: [...o.matrixWorld.elements],
          start,
          count,
          flags,
        });
      }
      groups.push([m, meshes.length]);
    }
    return { meshes, tones, groups, panes };
  }
  show(object, p) {
    const g = new T.BufferGeometry(),
      n = p.chart.length,
      a = (name, list, size, whole) =>
        g.setAttribute(name, new T.BufferAttribute(list, size, whole));
    a('position', p.pos, 3);
    a('facing', p.facing, 4, true);
    a('uv', p.uv, 2);
    a('spot', p.spots, 2, true);
    g.setIndex(new T.BufferAttribute(n < 65536 ? new Uint16Array(p.idx) : p.idx, 1));
    let from = 0;
    const list = p.groups.map(([m, last], k) => {
      const to = last ? p.ends[last - 1] : 0;
      g.addGroup(from, to - from, k);
      from = to;
      return this.material(m);
    });
    const mesh = new T.Mesh(g, list);
    mesh.matrixAutoUpdate = false;
    p.meshes = [mesh];
    for (const o of p.panes) {
      const e = new T.Mesh(o.geometry, o.material);
      e.matrixAutoUpdate = false;
      e.matrixWorld.copy(o.matrixWorld);
      e.userData.pane = true;
      p.meshes.push(e);
    }
    this.group.add(...p.meshes);
    this.parts.set(object, p);
    /* the corners are on the graphics card and in the tree now */
    for (const k of [
      'pos',
      'facing',
      'uv',
      'at',
      'flags',
      'chart',
      'idx',
      'spots',
      'order',
      'charts',
    ])
      delete p[k];
  }
  /* The material of the 3D view in the light of this file */
  material(m) {
    if (this.made.has(m)) return this.made.get(m);
    const known = this.own.describe(m) ?? {},
      glow =
        known.emit ??
        (m.emissive ? m.emissive.toArray().map((v) => v * m.emissiveIntensity) : [0, 0, 0]),
      on = (key, yes) => (yes ? { [key]: '' } : {}),
      /* the photos calculate leaves and lamps by themselves */
      made = new T.RawShaderMaterial({
        glslVersion: T.GLSL3,
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: known.leaf ? T.DoubleSide : m.side,
        defines: {
          ...on('MAP', m.map),
          ...on('BUMP', m.normalMap && !known.brushed),
          ...on('ROUGH', m.roughnessMap),
          ...on('METAL', m.metalnessMap),
          ...on('BOTH', m.side === T.DoubleSide || known.leaf),
          ...on('GLASS', known.glass),
          ...(m.alphaTest > 0 || m.transparent ? { HOLES: (m.alphaTest || 0.5).toFixed(2) } : {}),
          ...MIRROR,
        },
        uniforms: {
          ...this.shared,
          color: {
            value: new T.Color(...(known.color ?? (m.color ? m.color.toArray() : [1, 1, 1]))),
          },
          glow: { value: new T.Vector3(...glow) },
          /* its fine lines only blur what it mirrors */
          rough: { value: (m.roughness ?? 1) + (known.brushed ? 0.08 : 0) },
          metal: { value: m.metalness ?? 0 },
          bump: { value: m.normalScale?.x ?? 1 },
          map: { value: m.map ?? null },
          turn: { value: m.map?.matrix ?? new T.Matrix3() },
          bumps: { value: m.normalMap ?? null },
          roughs: { value: m.roughnessMap ?? null },
        },
        ...(known.glass && {
          transparent: true,
          depthWrite: false,
          premultipliedAlpha: true,
          blending: T.CustomBlending,
          blendSrc: T.OneFactor,
          blendDst: T.OneMinusSrcAlphaFactor,
        }),
      });
    if (known.glass) made.defines.GLASS = '';
    this.made.set(m, made);
    return made;
  }

  /* ----- Pictures ----- */
  /* Which walls stand in the way was decided by view3d.js */
  places(inside) {
    for (const [o, p] of this.parts) {
      const on = o.userData.can ? inside : o.visible;
      for (const m of p.meshes) m.visible = on;
    }
    this.heaven.visible = inside;
  }
  paint(cam) {
    const { own, shared } = this,
      r = own.renderer;
    r.getDrawingBufferSize(shared.screen.value);
    this.places(own.within(cam.position));
    this.scene.background = own.scene.background;
    r.render(this.scene, cam);
    this.shifts = 0;
    this.drawn = performance.now();
  }
  /* While the camera stands still: one more picture, a part of a dot aside, averaged with those before.
     Thin lines, which are dotted in a single picture, become smooth. Gives true when all are taken. */
  smooth(cam) {
    if (this.shifts >= SHIFTS.length) return true;
    if (performance.now() - this.drawn < 100) return false;
    const r = this.own.renderer,
      { x: w, y: h } = r.getDrawingBufferSize(new T.Vector2()),
      c = cam.clone(),
      auto = r.autoClear;
    if (this.before?.image.width !== w || this.before.image.height !== h) {
      this.before?.dispose();
      this.before = new T.FramebufferTexture(w, h);
    }
    this.average ??= new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.RawShaderMaterial({
        ...AVERAGE,
        glslVersion: T.GLSL3,
        uniforms: { before: { value: null }, share: { value: 1 } },
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
    );
    r.copyFramebufferToTexture(this.before);
    c.setViewOffset(w, h, ...SHIFTS[this.shifts++], w, h);
    r.render(this.scene, c);
    const { before, share } = this.average.material.uniforms;
    before.value = this.before;
    share.value = this.shifts / (this.shifts + 1);
    this.average.frustumCulled = false;
    r.autoClear = false;
    r.render(this.average, c);
    r.autoClear = auto;
    return false;
  }
  /* Everything with all walls, for measuring and for the reflections */
  whole(mode, draw) {
    const old = this.shared.mode.value;
    for (const p of this.parts.values()) for (const m of p.meshes) m.visible = !m.userData.pane;
    this.heaven.visible = true;
    this.scene.background = null;
    this.shared.mode.value = mode;
    draw();
    this.shared.mode.value = old;
  }
  /* The exposure of the photos: measured on the light at the best place to stand */
  expose() {
    const r = this.own.renderer,
      [w, h] = [96, 60],
      t = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType }),
      data = new Uint16Array(w * h * 4);
    this.whole(1, () => {
      r.setRenderTarget(t);
      r.clear();
      r.render(this.scene, this.view);
      r.setRenderTarget(null);
    });
    r.readRenderTargetPixels(t, 0, 0, w, h, data);
    t.dispose();
    const light = Float32Array.from(data, (v) => T.DataUtils.fromHalfFloat(v) / 2),
      grey = new Float32Array(light.length).fill(0.5),
      bright = [];
    for (let i = 0; i < light.length; i += 4) {
      const l = 2 * (0.2126 * light[i] + 0.7152 * light[i + 1] + 0.0722 * light[i + 2]);
      if (l > 0) bright.push(l);
    }
    bright.sort((a, b) => a - b);
    this.shared.ev.value.set(...meter(light, grey, KEY.day, 4));
    this.light.hidden((bright[bright.length >> 1] || 1) * 0.6, this.shared.ev.value);
  }
  /* What stone, steel and glass mirror: the lit room, seen from its middle */
  reflect() {
    const r = this.own.renderer,
      cube = (this.cube ??= new T.WebGLCubeRenderTarget(SEEN, {
        type: T.HalfFloatType,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
      })),
      eye = (this.eye ??= new T.CubeCamera(4, 3000, cube));
    eye.position.copy(this.shared.middle.value);
    eye.updateMatrixWorld(true);
    this.whole(2, () => eye.update(r, this.scene));
    this.pmrem ??= new T.PMREMGenerator(r);
    this.mirror = this.pmrem.fromCubemap(cube.texture, this.mirror ?? null);
    this.shared.room.value = this.mirror.texture;
    this.shared.mirrors.value = true;
  }
  /* One step of the calculation. Gives true when the picture changed. */
  step(gentle) {
    if (!this.light?.step(gentle)) return false;
    if (this.fresh || !this.ready) this.expose();
    this.reflect();
    this.ready = true;
    return true;
  }
  get done() {
    return !!this.light?.done;
  }
}
const plain = (a, size) => {
  if (!a.isInterleavedBufferAttribute && !a.normalized && a.itemSize === size) return a.array;
  const out = new Float32Array(a.count * size);
  for (let i = 0; i < a.count; i++)
    for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
  return out;
};

/* Cuts many things at the same time, beside the page. Gives (list of meshes, fine) => parts. */
function helpers() {
  const many = Math.max(1, Math.min(4, (navigator.hardwareConcurrency ?? 2) - 1)),
    waiting = new Map();
  let team = [],
    id = 0;
  try {
    team = Array.from({ length: many }, () => {
      const w = new CutWorker();
      w.onmessage = ({ data }) => {
        waiting.get(data.id)?.(data.p);
        waiting.delete(data.id);
      };
      /* where workers are not allowed, the page does it by itself */
      w.onerror = (e) => {
        e.preventDefault();
        team = [];
        for (const f of waiting.values()) f(null);
        waiting.clear();
      };
      return w;
    });
  } catch {
    team = [];
  }
  return async (lists, fine) => {
    const busy = team.map(() => 0),
      size = (meshes) => meshes.reduce((s, m) => s + m.pos.length, 0);
    return Promise.all(
      lists.map(async (meshes) => {
        const p =
          team.length &&
          (await new Promise((ok) => {
            const w = busy.indexOf(Math.min(...busy));
            busy[w] += size(meshes);
            waiting.set(++id, ok);
            team[w].postMessage({ id, meshes, fine });
          }));
        return p || shape(meshes, fine);
      }),
    );
  };
}
