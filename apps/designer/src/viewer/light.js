/* Calculates the light of the whole kitchen on the graphics card of the customer, a small step at a
   time, and keeps it in a light map (see charts.js). It starts rough after a moment and gets finer
   while the customer looks around. */
import * as T from 'three';
import { CHART, NUMBERS, Shelves, tiles } from './charts.js';
import { BOUNCE, DIRECT, SMOOTH, TILES } from './shaders.js';

const WIDE = 2048,
  /* triangles take 5 points of a picture each, nodes 4; every part starts in a new row */
  ROW = 320,
  NODE_ROW = WIDE / 4,
  LAMPS = 64,
  /* rays per dot and step */
  SPP = 2;

const picture = (data, w, h, type = T.FloatType) => {
  const t = new T.DataTexture(data, w, h, T.RGBAFormat, type);
  t.needsUpdate = true;
  return t;
};

/* The programs, each as a material of three.js: the average so far, with the new step mixed in */
export const PROGRAMS = () =>
  Object.fromEntries(
    Object.entries({ direct: DIRECT, bounce: BOUNCE, smooth: SMOOTH }).map(
      ([k, fragmentShader]) => [
        k,
        new T.RawShaderMaterial({
          glslVersion: T.GLSL3,
          vertexShader: TILES,
          fragmentShader,
          depthTest: false,
          depthWrite: false,
          side: T.DoubleSide,
          transparent: true,
          blending: T.CustomBlending,
          blendSrc: T.ConstantAlphaFactor,
          blendDst: T.OneMinusConstantAlphaFactor,
        }),
      ],
    ),
  );

export class Light {
  /* lamps, sun: see photo/lights.js. sky: the texture of media/sky.webp. plain: colour around a room
     that has no ceiling. size: [width, height] of the light map. */
  constructor(renderer, { lamps, sun, sky, plain, size }) {
    this.r = renderer;
    this.size = size;
    this.parts = new Set();
    const [w, h] = size,
      target = (filter) =>
        new T.WebGLRenderTarget(w, h, {
          type: T.HalfFloatType,
          minFilter: filter,
          magFilter: filter,
          depthBuffer: false,
          generateMipmaps: false,
        });
    this.direct = target(T.NearestFilter);
    this.bounce = target(T.NearestFilter);
    this.shown = target(T.LinearFilter);
    const list = lamps.slice(0, LAMPS),
      f = new Float32Array(LAMPS * 5 * 4);
    list.forEach((l, i) =>
      f.set([...l.pos, l.kind, ...l.u, l.area, ...l.v, l.power, ...l.n, 0, ...l.color, 0], i * 20),
    );
    this.common = {
      tiles: { value: null },
      size: { value: new T.Vector2(w, h) },
      base: { value: 0 },
      nodes: { value: null },
      tris: { value: null },
      lamps: { value: picture(f, LAMPS * 5, 1) },
      sky: { value: sky },
      light: { value: this.shown.texture },
      count: { value: list.length },
      turn: { value: 0 },
      SPP: { value: SPP },
      sun: { value: new T.Vector3(...(sun?.dir ?? [0, 1, 0])) },
      sunLight: { value: new T.Vector3(...(sun?.color ?? [0, 0, 0])) },
      plain: { value: new T.Vector3(...(plain ?? [-1, -1, -1])) },
      direct: { value: this.direct.texture },
      bounce: { value: this.bounce.texture },
      wide: { value: new T.Vector2() },
      dim: { value: new T.Vector3(0.05, 0.05, 0.05) },
      share: { value: 1 },
    };
    this.programs = PROGRAMS();
    for (const p of Object.values(this.programs)) p.uniforms = this.common;
    this.quad = new T.InstancedBufferGeometry();
    this.quad.setAttribute('position', new T.BufferAttribute(new Float32Array(12), 3));
    this.quad.setIndex([0, 1, 2, 2, 1, 3]);
    this.mesh = new T.Mesh(this.quad, this.programs.direct);
    this.mesh.frustumCulled = false;
    this.camera = new T.Camera();
    this.shelves = new Shelves(w, h);
    this.work = null;
    this.now = null;
    this.dots = 4096;
    this.fence = null;
    this.turns = 0;
  }
  /* parts: what shape() in charts.js gives, one for every cabinet, wall ..., with `tones`: the colour
     of every mesh of it as light sees it. Gives false when the light map is full. */
  add(parts) {
    const all = [];
    for (const p of parts) {
      const n = p.charts.length / CHART;
      p.spot = new Uint16Array(n * 2);
      for (let c = 0; c < n; c++) all.push([p, c, p.charts[c * CHART + 1], p.charts[c * CHART]]);
    }
    all.sort((a, b) => b[2] - a[2] || b[3] - a[3]);
    for (const [p, c, h, w] of all) {
      const at = this.shelves.put(w, h);
      if (!at) return false;
      p.spot.set(at, c * 2);
    }
    const [W, H] = this.size;
    for (const p of parts) {
      const n = p.chart.length,
        spots = (p.spots = new Uint16Array(n * 2));
      for (let i = 0; i < n; i++) {
        const c = p.chart[i] * 2;
        spots[i * 2] = Math.round(((p.spot[c] + p.at[i * 2]) / W) * 65535);
        spots[i * 2 + 1] = Math.round(((p.spot[c + 1] + p.at[i * 2 + 1]) / H) * 65535);
      }
      p.list = [];
      for (let c = 0; c * 2 < p.spot.length; c++)
        tiles(p.charts, c, p.spot[c * 2], p.spot[c * 2 + 1], p.list);
      this.table(p);
      this.parts.add(p);
    }
    return true;
  }
  remove(parts) {
    for (const p of parts) this.parts.delete(p);
  }
  /* The triangles of a part as the graphics card gets them, in the order of its tree */
  table(p) {
    const { pos, idx, spots, flags, order, tones, ends, nodes } = p;
    p.count = order.length;
    if (!p.count) return;
    const out = new Float32Array(Math.ceil(order.length / ROW) * ROW * 20),
      mesh = new Uint16Array(idx.length / 3);
    ends.forEach((e, k) => mesh.fill(k, (ends[k - 1] ?? 0) / 3, e / 3));
    for (let n = 0; n < order.length; n++) {
      const o = n * 20,
        t = order[n] * 3,
        a = idx[t],
        b = idx[t + 1],
        c = idx[t + 2],
        tone = tones[mesh[order[n]]];
      for (let q = 0; q < 3; q++) {
        const v = pos[a * 3 + q];
        out[o + q] = v;
        out[o + 4 + q] = pos[b * 3 + q] - v;
        out[o + 8 + q] = pos[c * 3 + q] - v;
        out[o + 3 + q * 4] = tone[q];
      }
      out[o + 12] = spots[a * 2] / 65535;
      out[o + 13] = spots[a * 2 + 1] / 65535;
      out[o + 14] = spots[b * 2] / 65535;
      out[o + 15] = spots[b * 2 + 1] / 65535;
      out[o + 16] = spots[c * 2] / 65535;
      out[o + 17] = spots[c * 2 + 1] / 65535;
      out[o + 18] = flags[a] & 3;
      out[o + 19] = flags[a] & 8 ? 0.046 : 0;
    }
    p.tris = out;
    p.box = [...nodes.slice(0, 3), ...nodes.slice(4, 7)];
  }
  /* Puts all parts together for the graphics card. The first `first` tiles are those of `fresh` parts. */
  pack(fresh) {
    const parts = [...fresh, ...[...this.parts].filter((p) => !fresh.includes(p))],
      n = parts.reduce((s, p) => s + p.list.length / NUMBERS, 0),
      perRow = Math.floor(WIDE / 6),
      rows = Math.ceil(n / perRow),
      f = new Float32Array(rows * perRow * NUMBERS);
    let to = 0;
    for (const p of parts) {
      f.set(p.list, to);
      to += p.list.length;
    }
    this.swap('tiles', f, perRow * 6);
    this.tiles = n;
    this.first = fresh.reduce((s, p) => s + p.list.length / NUMBERS, 0);
    this.sizes = new Uint32Array(n + 1);
    for (let i = 0; i < n; i++)
      this.sizes[i + 1] = this.sizes[i] + f[i * NUMBERS + 2] * f[i * NUMBERS + 3] + 12;

    const solid = parts.filter((p) => p.count);
    let t = 0,
      m = solid.length;
    for (const p of solid) {
      p.t0 = t;
      p.n0 = m;
      t += p.tris.length / 20;
      m += p.nodes.length / 16;
    }
    const tris = new Float32Array(t * 20),
      nodes = new Float32Array(Math.ceil(m / NODE_ROW) * NODE_ROW * 16);
    for (const p of solid) {
      tris.set(p.tris, p.t0 * 20);
      nodes.set(p.nodes, p.n0 * 16);
      const refs = new Uint32Array(p.nodes.buffer, p.nodes.byteOffset, p.nodes.length);
      for (let i = 0; i < p.nodes.length; i += 16)
        for (const k of [3, 7]) {
          const r = refs[i + k];
          nodes[p.n0 * 16 + i + k] =
            r >>> 31 ? -((p.t0 + (r & 0x7ffffff)) * 4 + ((r >>> 27) & 15)) - 1 : p.n0 + r;
        }
      p.ref = nodes[p.n0 * 16 + 3];
    }
    roof(nodes, solid);
    this.swap('tris', tris, ROW * 5);
    this.swap('nodes', nodes, WIDE);
  }
  swap(name, data, w) {
    const old = this.common[name];
    old.value?.dispose();
    old.value = picture(data, w, data.length / 4 / w);
  }
  /* Starts to calculate. fresh: parts that are new; the others keep the light they have for now. */
  start(fresh, most) {
    this.pack(fresh);
    const all = fresh.length === this.parts.size;
    this.work = this.plan(all, most);
    this.now = null;
    this.turns = 0;
    this.done = false;
    /* a door that just opened gets some light at once */
    if (!all)
      for (const what of ['direct', 'bounce', 'smooth']) this.draw(what, 0, this.first, 0, 0);
  }
  /* What has to be done, in steps: [program, first tile, tile after the last, number of the turn, turns
     before it] */
  *plan(all, most) {
    const some = this.first;
    if (some) {
      /* light goes from surface to surface: a few rough rounds first */
      for (let k = 0; k < 4; k++) yield ['direct', 0, some, k, k];
      yield ['smooth', 0, some, 4, 0];
      for (let round = 0, k = 0; round < (all ? 7 : 3); round++) {
        for (let j = 0; j < 2; j++, k++) yield ['bounce', 0, some, k, j];
        yield ['smooth', 0, some, 4, 2];
      }
    }
    if (!all) yield ['shown'];
    const n = this.tiles;
    let d = 0;
    for (let k = 0; k < most; k++) {
      /* what comes straight from a lamp is clean sooner */
      if (k < Math.max(16, most / 3)) {
        yield ['direct', 0, n, k, k];
        d = k + 1;
      }
      yield ['bounce', 0, n, k, k];
      if ([4, 12, 32, 64, 128, most].includes(k + 1) && (all || k > 4)) {
        yield ['smooth', 0, n, d, k + 1];
        yield ['shown'];
      }
    }
  }
  /* Does one step. gentle: the customer is moving, so leave the graphics card alone as far as possible.
     Gives true when there is new light to show. */
  step(gentle) {
    const gl = this.r.getContext();
    if (this.fence) {
      const s = gl.clientWaitSync(this.fence.sync, 0, 0);
      if (s === gl.TIMEOUT_EXPIRED) return false;
      gl.deleteSync(this.fence.sync);
      const ms = performance.now() - this.fence.at;
      this.spent = (this.spent ?? 0) + ms;
      const aim = gentle ? 9 : 24;
      this.dots = Math.max(1024, Math.min(1 << 21, this.dots * (ms > aim ? 0.6 : 1.4)));
      this.fence = null;
    }
    if (!this.work) return false;
    for (;;) {
      if (!this.now) {
        const { value, done } = this.work.next();
        if (done) {
          this.work = null;
          this.done = true;
          return false;
        }
        if (value[0] === 'shown') return true;
        this.now = { value, from: value[1] };
      }
      const { value, from } = this.now,
        [what, , end, a, b] = value;
      let to = from + 1;
      while (
        to < end &&
        this.sizes[to + 1] - this.sizes[from] < this.dots * (what === 'smooth' ? 8 : 1)
      )
        to++;
      this.draw(what, from, to, a, b);
      if (to < end) this.now.from = to;
      else this.now = null;
      this.fence = {
        sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0),
        at: performance.now(),
      };
      gl.flush();
      return false;
    }
  }
  draw(what, from, to, a, b) {
    const r = this.r,
      c = this.common,
      p = this.programs[what],
      old = r.getRenderTarget(),
      auto = r.autoClear;
    if (what === 'smooth') {
      const far = (n, k, least) =>
        Math.min(6, Math.max(least, k / Math.sqrt(Math.max(1, n) * SPP)));
      c.wide.value.set(far(a, 6, 1.5), far(b, 24, 2.5));
      p.blendAlpha = 1;
    } else {
      c.turn.value = a;
      p.blendAlpha = 1 / (b + 1);
      this.turns++;
    }
    c.base.value = from;
    this.quad.instanceCount = to - from;
    this.mesh.material = p;
    p.uniformsNeedUpdate = true;
    r.autoClear = false;
    r.setRenderTarget(what === 'smooth' ? this.shown : this[what]);
    r.render(this.mesh, this.camera);
    r.setRenderTarget(old);
    r.autoClear = auto;
  }
  /* What no light reaches gets this much, white on the screen: only the edges of it are ever seen, as
     thin lines between cabinets, and black ones look dotted from far away */
  hidden(much, ev) {
    const { value } = this.common.dim;
    value.set(1 / ev.x, 1 / ev.y, 1 / ev.z);
    value.multiplyScalar(much / (0.2126 * value.x + 0.7152 * value.y + 0.0722 * value.z));
  }
  dispose() {
    for (const t of [this.direct, this.bounce, this.shown]) t.dispose();
    for (const p of Object.values(this.programs)) p.dispose();
    for (const k of ['tiles', 'nodes', 'tris', 'lamps']) this.common[k].value?.dispose();
    this.quad.dispose();
  }
}

/* The top of the tree: over the parts, each of which has a tree of its own. Takes nodes 0 to n - 1. */
export function roof(nodes, parts) {
  let used = 1;
  const put = (at, side, box, ref) => {
      nodes.set(box.slice(0, 3), at * 16 + side * 8);
      nodes[at * 16 + 3 + side * 4] = ref;
      nodes.set(box.slice(3), at * 16 + side * 8 + 4);
    },
    around = (list) =>
      [0, 1, 2, 3, 4, 5].map((k) =>
        list.reduce((v, p) => (k < 3 ? Math.min : Math.max)(v, p.box[k]), k < 3 ? 1e30 : -1e30),
      ),
    split = (list, at) => {
      const b = around(list),
        k = [0, 1, 2].reduce((m, q) => (b[q + 3] - b[q] > b[m + 3] - b[m] ? q : m), 0),
        s = [...list].sort((p, q) => p.box[k] + p.box[k + 3] - q.box[k] - q.box[k + 3]),
        half = s.length >> 1;
      [s.slice(0, half), s.slice(half)].forEach((q, side) => {
        if (q.length === 1) put(at, side, q[0].box, q[0].ref);
        else {
          const next = used++;
          put(at, side, around(q), next);
          split(q, next);
        }
      });
    };
  if (parts.length > 1) split(parts, 0);
  else {
    const none = [1e30, 1e30, 1e30, 1e30, 1e30, 1e30];
    put(0, 0, parts[0]?.box ?? none, parts[0]?.ref ?? -1);
    put(0, 1, none, -1);
  }
}
