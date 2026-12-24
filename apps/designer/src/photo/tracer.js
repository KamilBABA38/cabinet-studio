/* The photo render on the graphics card, through WebGPU. It keeps the scene, the textures and the
   prepared programs between photos, so that a second photo of the same kitchen starts at once.

   openTracer() gives null when this computer cannot do it; view3d.js then uses the older engine. */
import { GLOW, JUDGE, LIGHTS, MATS, METER, RESOLVE, SMALLER, TRACE, UNLIST } from './shader.js';
import { DEVELOP } from './shader-develop.js';
import { meter } from './develop.js';
import { allBlocks, bite, cost, dirty, pace } from './plan.js';
import { pack } from './pack.js';
import PackWorker from './worker.js?worker&inline';

const U = globalThis.GPUBufferUsage ?? {},
  TU = globalThis.GPUTextureUsage ?? {},
  FRAME = 240,
  LIGHT = 80,
  MAT = 64;
export const WEIGHTS =
  'https://cdn.jsdelivr.net/gh/pissang/oidn-web@0.7.1/weights/rt_hdr_calb_cnrm.tza';

/* Packs the scene in the background; where workers are not allowed, right here */
function packed(meshes) {
  return new Promise((ok, no) => {
    let w;
    const here = () => {
      try {
        ok(pack(meshes));
      } catch (e) {
        no(e);
      }
    };
    try {
      w = new PackWorker();
    } catch {
      here();
      return;
    }
    w.onmessage = ({ data }) => {
      w.terminate();
      if (data.error) no(new Error(data.error));
      else ok(data);
    };
    w.onerror = (e) => {
      e.preventDefault();
      w.terminate();
      here();
    };
    w.postMessage(meshes);
  });
}

/* careful: use less memory, after the graphics card gave up once. weights: where the numbers of the noise
   filter are */
export async function openTracer(careful = false, weights = WEIGHTS) {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  /* a fallback adapter calculates on the processor, slower than the older engine does */
  if (!adapter || adapter.isFallbackAdapter || adapter.info?.isFallbackAdapter) return null;
  const L = adapter.limits,
    want = Object.fromEntries(
      [
        'maxStorageBufferBindingSize',
        'maxBufferSize',
        'maxComputeWorkgroupStorageSize',
        'maxComputeWorkgroupsPerDimension',
        'maxComputeWorkgroupSizeX',
        'maxComputeInvocationsPerWorkgroup',
      ].map((k) => [k, L[k]]),
    ),
    device = await adapter.requestDevice({
      requiredFeatures: ['shader-f16', 'timestamp-query', 'bgra8unorm-storage'].filter((f) =>
        adapter.features.has(f),
      ),
      requiredLimits: want,
    });
  return new Tracer(device, adapter, careful, weights);
}

class Tracer {
  constructor(device, adapter, careful, weights) {
    this.device = device;
    this.weights = weights;
    this.dead = false;
    /* graphics built into the processor share its memory: smaller textures */
    this.small =
      careful ||
      !/nvidia|amd/i.test(adapter.info?.vendor ?? '') ||
      adapter.limits.maxBufferSize < 2 ** 30;
    device.lost.then((i) => {
      if (i.reason !== 'destroyed') console.warn('graphics card lost', i.message);
      this.dead = true;
    });
    /* no memory left, or something this card cannot do: this engine is of no more use */
    device.addEventListener('uncapturederror', (e) => {
      if (!this.dead) console.warn('graphics card', e.error.message);
      this.dead = true;
    });
    this.linear = device.createSampler({
      addressModeU: 'repeat',
      addressModeV: 'repeat',
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'linear',
    });
    this.edge = device.createSampler({
      addressModeU: 'repeat',
      magFilter: 'linear',
      minFilter: 'linear',
    });
    this.clamp = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.layers = {};
    this.ready = this.compile();
    this.ready.catch(() => {});
  }
  async compile() {
    const d = this.device,
      compute = (label, code) =>
        d.createComputePipelineAsync({
          label,
          layout: 'auto',
          compute: { module: d.createShaderModule({ label, code }) },
        }),
      screen = (label, code, format) => {
        const module = d.createShaderModule({ label, code });
        return d.createRenderPipelineAsync({
          label,
          layout: 'auto',
          vertex: { module },
          fragment: { module, targets: [{ format }] },
        });
      };
    this.format = navigator.gpu.getPreferredCanvasFormat();
    const names = [
        'trace',
        'judge',
        'resolve',
        'meter',
        'mipColor',
        'mipData',
        'glow',
        'unlist',
        'dev',
      ],
      made = await Promise.all([
        compute('trace', TRACE),
        compute('judge', JUDGE),
        compute('resolve', RESOLVE),
        compute('meter', METER),
        screen('mip color', SMALLER, 'rgba8unorm-srgb'),
        screen('mip data', SMALLER, 'rgba8unorm'),
        screen('glow', GLOW, 'rgba16float'),
        screen('unlist', UNLIST, 'rgba16float'),
        screen('develop', DEVELOP, this.format),
      ]);
    this.pipe = Object.fromEntries(names.map((n, i) => [n, made[i]]));
    performance.mark('photo:compiled');
  }
  /* The noise filter: a network that is downloaded once and then kept by the browser */
  filter() {
    return (this.unet ??= (async () => {
      const { initUNetFromURL } = await import('oidn-web/dist/oidn.js');
      return initUNetFromURL(this.weights, { device: this.device }, { aux: true, hdr: true });
    })().catch((e) => {
      console.warn('noise filter', e);
      this.unet = null;
      return null;
    }));
  }
  buffer(size, usage, label) {
    return this.device.createBuffer({
      size: Math.max(16, Math.ceil(size / 16) * 16),
      usage,
      label,
    });
  }
  store(data, label) {
    const b = this.buffer(data.byteLength, U.STORAGE | U.COPY_DST, label);
    this.device.queue.writeBuffer(b, 0, data);
    return b;
  }
  /* ----- The room and what is in it. key: the same key means the same geometry. ----- */
  async setScene({ key, meshes }) {
    if (this.scene?.key === key) return;
    const s = await packed(meshes());
    performance.mark('photo:tree');
    if (this.dead) return;
    for (const k of ['nodes', 'tris', 'info']) this.scene?.[k].destroy();
    this.scene = {
      key,
      count: s.count,
      nodes: this.store(s.nodes, 'nodes'),
      tris: this.store(s.tris, 'tris'),
      info: this.store(s.info, 'info'),
    };
  }
  /* textures: [{ id, source, color, flip, size }]. Returns a number per texture for the materials. */
  async setTextures(list) {
    const cap = this.small ? 1024 : 2048,
      groups = [[], [], [], []],
      ids = [];
    for (const t of list) {
      const n = Math.max(t.source.width, t.source.height),
        g = (t.color ? 0 : 2) + (n > 1024 ? 0 : 1);
      ids.push(g * 256 + groups[g].length + 1);
      groups[g].push(t);
    }
    await Promise.all(
      groups.map(async (g, k) => {
        const key = g.map((t) => t.id).join(),
          old = this.layers[k];
        if (old?.key === key) return;
        const size = g.length ? (k % 2 ? cap / 2 : cap) : 4,
          color = k < 2,
          format = color ? 'rgba8unorm-srgb' : 'rgba8unorm',
          mips = Math.log2(size) + 1,
          tex = this.device.createTexture({
            label: 'textures ' + k,
            size: [size, size, Math.max(1, g.length)],
            format,
            mipLevelCount: mips,
            usage: TU.TEXTURE_BINDING | TU.COPY_DST | TU.RENDER_ATTACHMENT,
          });
        /* one after the other, so that the window stays usable */
        for (const [layer, t] of g.entries()) {
          const fits = t.source.width === size && t.source.height === size,
            bmp = fits
              ? t.source
              : await createImageBitmap(t.source, {
                  resizeWidth: size,
                  resizeHeight: size,
                  resizeQuality: 'high',
                  premultiplyAlpha: 'none',
                  colorSpaceConversion: 'none',
                });
          if (fits) await new Promise((ok) => setTimeout(ok));
          if (this.dead) return;
          this.device.queue.copyExternalImageToTexture(
            { source: bmp, flipY: t.flip },
            { texture: tex, origin: [0, 0, layer] },
            [size, size],
          );
          if (!fits) bmp.close();
          this.mips(tex, layer, mips, color ? this.pipe.mipColor : this.pipe.mipData);
        }
        old?.tex.destroy();
        this.layers[k] = { key, tex };
      }),
    );
    return ids;
  }
  mips(tex, layer, n, pipe) {
    const e = this.device.createCommandEncoder(),
      view = (m) =>
        tex.createView({
          dimension: '2d',
          baseArrayLayer: layer,
          arrayLayerCount: 1,
          baseMipLevel: m,
          mipLevelCount: 1,
        });
    for (let m = 1; m < n; m++) this.pass(e, pipe, view(m), [view(m - 1), this.clamp]);
    this.device.queue.submit([e.finish()]);
  }
  pass(e, pipe, view, inputs) {
    const p = e.beginRenderPass({
      colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }],
    });
    p.setPipeline(pipe);
    p.setBindGroup(0, this.group(pipe, 0, inputs));
    p.draw(3);
    p.end();
  }
  group(pipe, n, list) {
    return this.device.createBindGroup({
      layout: pipe.getBindGroupLayout(n),
      entries: list.map((r, binding) => ({
        binding,
        resource: r instanceof GPUBuffer ? { buffer: r } : r,
      })),
    });
  }
  /* sky: { id, data (half floats, RGBA), width, height } or null */
  setSky(sky) {
    const id = sky?.id ?? 'none';
    if (this.sky?.id === id) return;
    const w = sky?.width ?? 1,
      h = sky?.height ?? 1,
      tex = this.device.createTexture({
        size: [w, h],
        format: 'rgba16float',
        usage: TU.TEXTURE_BINDING | TU.COPY_DST,
      });
    this.device.queue.writeTexture(
      { texture: tex },
      sky?.data ?? new Uint16Array(4).fill(0x3c00),
      { bytesPerRow: w * 8 },
      [w, h],
    );
    this.sky?.tex.destroy();
    this.sky = { id, tex };
  }
  setMaterials(list) {
    if (list.length > MATS) throw new Error('This kitchen has too many materials.');
    const f = new Float32Array((MATS * MAT) / 4),
      u = new Uint32Array(f.buffer);
    list.forEach((m, i) => {
      const o = i * 16;
      f.set([...m.color, m.rough, ...m.emit, m.metal], o);
      u.set([...m.tex, m.flags], o + 8);
      f.set([m.bump, m.shine, m.light, m.spread], o + 12);
    });
    this.mats ??= this.buffer(f.byteLength, U.UNIFORM | U.COPY_DST, 'materials');
    this.device.queue.writeBuffer(this.mats, 0, f);
  }
  setLights(list) {
    const n = Math.min(LIGHTS, list.length),
      f = new Float32Array((LIGHTS * LIGHT) / 4);
    for (let i = 0; i < n; i++) {
      const l = list[i];
      f.set([...l.pos, l.kind, ...l.u, l.area, ...l.v, l.power, ...l.n, 0, ...l.color, 0], i * 20);
    }
    this.lights ??= this.buffer(f.byteLength, U.UNIFORM | U.COPY_DST, 'lights');
    this.device.queue.writeBuffer(this.lights, 0, f);
    this.lightCount = n;
  }
  /* ----- One photo -----
     f: camera and light, see frameData(); `ev`: an exposure that is known already. q: a row of QUALITY. canvas: a 2D canvas that keeps the photo.
     tell(state, part, preview): progress. live(): false when the photo is no longer wanted. */
  async shoot(f, q, canvas, key, tell, live) {
    const d = this.device,
      { w: W, h: H } = q,
      n = W * H,
      on = () => live() && !this.dead,
      done = () => d.queue.onSubmittedWorkDone(),
      junk = [],
      own = (b) => (junk.push(b), b);
    try {
      const frame = own(this.buffer(FRAME, U.UNIFORM | U.COPY_DST, 'frame')),
        step = own(this.buffer(16, U.UNIFORM | U.COPY_DST, 'step')),
        blocks = allBlocks(W, H),
        list = own(this.buffer(blocks.byteLength, U.STORAGE | U.COPY_DST, 'blocks')),
        sums = ['light', 'colour', 'direction'].map((l) =>
          own(this.buffer(n * 16, U.STORAGE | U.COPY_DST, l)),
        ),
        nx = Math.ceil(W / 8),
        ny = Math.ceil(H / 8),
        err = own(this.buffer(nx * ny * 4, U.STORAGE | U.COPY_SRC, 'error')),
        grid = own(this.buffer(160 * 96 * 32, U.STORAGE | U.COPY_SRC, 'meter')),
        pic = (format, usage) =>
          own(d.createTexture({ size: [W, H], format, usage: usage | TU.TEXTURE_BINDING })),
        avg = pic('rgba16float', TU.STORAGE_BINDING),
        avgA = pic('rgba8unorm', TU.STORAGE_BINDING),
        avgN = pic('rgba8unorm', TU.STORAGE_BINDING),
        clean = pic('rgba16float', TU.RENDER_ATTACHMENT),
        glow = [0, 1].map(() =>
          own(
            d.createTexture({
              size: [W >> 2, H >> 2],
              format: 'rgba16float',
              usage: TU.TEXTURE_BINDING | TU.RENDER_ATTACHMENT,
            }),
          ),
        ),
        P = this.pipe,
        T = this.group(P.trace, 0, [
          frame,
          this.scene.nodes,
          this.scene.tris,
          this.scene.info,
          this.mats,
          this.lights,
          list,
          ...sums,
          step,
        ]),
        T1 = this.group(P.trace, 1, [
          this.linear,
          ...[0, 1, 2, 3].map((k) => this.layers[k].tex.createView({ dimension: '2d-array' })),
          this.sky.tex.createView(),
          this.edge,
        ]),
        J = this.group(P.judge, 0, [frame, ...sums, err]),
        R = this.group(P.resolve, 0, [
          frame,
          ...sums,
          avg.createView(),
          avgA.createView(),
          avgN.createView(),
        ]),
        Q = this.group(P.meter, 0, [frame, sums[0], sums[1], grid]);
      let ev = [1, 1, 1];
      const write = () => d.queue.writeBuffer(frame, 0, frameData(f, q, ev, this.lightCount));
      write();
      const compute = (pipe, groups, x, y = 1, watch = null) => {
        const e = d.createCommandEncoder(),
          p = e.beginComputePass(watch ? { timestampWrites: watch.writes } : undefined);
        p.setPipeline(pipe);
        groups.forEach((g, i) => p.setBindGroup(i, g));
        p.dispatchWorkgroups(x, y);
        p.end();
        watch?.keep(e);
        d.queue.submit([e.finish()]);
      };
      const read = async (src) => {
        const b = this.buffer(src.size, U.COPY_DST | U.MAP_READ, 'read'),
          e = d.createCommandEncoder();
        e.copyBufferToBuffer(src, 0, b, 0, src.size);
        d.queue.submit([e.finish()]);
        try {
          await b.mapAsync(GPUMapMode.READ);
          return new Float32Array(b.getMappedRange().slice(0));
        } finally {
          b.destroy();
        }
      };
      this.busy = 0;
      let seed = 1,
        aim = 30;
      /* `count` rays for every pixel of these blocks, in steps the computer hardly notices.
         Two steps wait in line, so that the graphics card never has to wait for this program. */
      const light = async (which, count, part) => {
        d.queue.writeBuffer(list, 0, which);
        let before = Promise.resolve(),
          at = performance.now();
        for (let first = 0; first < which.length && on();) {
          const m = Math.min(pace(this.cost, count, aim), which.length - first);
          d.queue.writeBuffer(step, 0, new Uint32Array([first, 0, count, seed]));
          const watch = this.watch();
          compute(P.trace, [T, T1], m, 1, watch);
          first += m;
          const mine = done().then(async () => {
            const now = performance.now(),
              ms = (await watch?.read()) ?? now - at;
            const was = at;
            at = now;
            this.busy = (this.busy ?? 0) + ms;
            this.cost = cost(this.cost, m * count, ms);
            aim = bite(aim, m * count * this.cost, now - was);
          });
          await before;
          mine.catch(() => {}); // handled where it is awaited
          before = mine;
          part?.(first / which.length);
        }
        await before;
      };
      const wipe = () => {
        const e = d.createCommandEncoder();
        for (const b of sums) e.clearBuffer(b);
        d.queue.submit([e.finish()]);
      };
      const g2 = canvas.getContext('2d', { willReadFrequently: true }),
        gpu = (this.screen ??= document.createElement('canvas')),
        dims = own(this.buffer(16, U.UNIFORM | U.COPY_DST, 'size')),
        blur = [0, 1].map(() => own(this.buffer(16, U.UNIFORM | U.COPY_DST, 'blur'))),
        look = own(this.buffer(16, U.UNIFORM | U.COPY_DST, 'look'));
      canvas.width = gpu.width = W;
      canvas.height = gpu.height = H;
      const ctx = (this.ctx ??= gpu.getContext('webgpu'));
      ctx.configure({ device: d, format: this.format, alphaMode: 'opaque' });
      d.queue.writeBuffer(dims, 0, new Uint32Array([W, H, 0, 0]));
      d.queue.writeBuffer(blur[0], 0, new Float32Array([3.52 / W, 0, 6, 0]));
      d.queue.writeBuffer(blur[1], 0, new Float32Array([0, 3.52 / H, 1e9, 0]));
      d.queue.writeBuffer(look, 0, new Float32Array([f.bloom ?? 0.05, f.grain ?? 0, W, H]));
      /* puts a picture of light on the screen as a photo */
      const show = (src, out) => {
        const e = d.createCommandEncoder();
        if (out) {
          this.pass(e, P.unlist, clean.createView(), [out, dims]);
          src = clean;
        }
        this.pass(e, P.glow, glow[0].createView(), [src.createView(), this.clamp, blur[0]]);
        this.pass(e, P.glow, glow[1].createView(), [glow[0].createView(), this.clamp, blur[1]]);
        this.pass(e, P.dev, ctx.getCurrentTexture().createView(), [
          src.createView(),
          glow[1].createView(),
          this.clamp,
          look,
        ]);
        d.queue.submit([e.finish()]);
        g2.drawImage(gpu, 0, 0);
      };
      const average = () => compute(P.resolve, [R], nx, ny);
      const tidy = async () => {
        const u = await this.filter();
        if (!u || !on()) return false;
        average();
        const img = (data) => ({ data, width: W, height: H }),
          out = await new Promise((ok, no) => {
            u.tileExecute({
              color: img(avg),
              albedo: img(avgA),
              normal: img(avgN),
              done: (o) => ok(o.data ?? o),
              error: no,
            });
          });
        if (!on()) return false;
        show(null, out);
        return true;
      };
      const expose = async () => {
        if (f.ev) {
          ev = f.ev;
          write();
          return;
        }
        compute(P.meter, [Q], 20, 12);
        const v = await read(grid),
          a = [],
          c = [];
        for (let i = 0; i < v.length; i += 8) {
          a.push(v[i], v[i + 1], v[i + 2]);
          c.push(v[i + 4], v[i + 5], v[i + 6]);
        }
        ev = meter(a, c, key, 3);
        write();
      };

      const t0 = performance.now();
      wipe();
      await light(blocks, 1);
      if (!on()) return null;
      await expose();
      average();
      show(avg);
      performance.mark('photo:first');
      tell('light', 0.01, false);
      /* the exposure is known now: count from here */
      wipe();
      seed++;
      let left = blocks,
        rays = 0,
        spent = 0,
        filtered = false,
        progress = 0.6,
        looks = [...q.looks];
      const net = this.filter();
      net.then(() => performance.mark('photo:filter'));
      const slow = () => (performance.now() - t0) / 1000 > q.budget;
      while (on() && left.length && rays < q.most && !(rays >= 8 && slow())) {
        const count = rays < 4 ? 1 : rays < 32 ? 4 : 8;
        await light(left, count, (p) => {
          const least = (rays + p * count) / q.least;
          tell('light', Math.min(0.97, least < 1 ? least * 0.6 : progress), filtered);
        });
        if (!on()) return null;
        rays += count;
        spent += left.length * 64 * count;
        if (rays >= q.least) {
          compute(P.judge, [J], nx, ny);
          left = dirty(left, await read(err), W, q.error);
        }
        progress = 0.6 + 0.37 * (1 - left.length / blocks.length);
        if (!filtered && rays <= 32) {
          average();
          show(avg);
        }
        if (looks.length && rays >= looks[0] && left.length) {
          while (rays >= looks[0]) looks.shift();
          if (rays <= 4) await expose();
          if (await tidy()) {
            if (!filtered) performance.mark('photo:preview');
            filtered = true;
          }
        }
      }
      if (!on()) return null;
      performance.mark('photo:lit');
      tell('clean', 1);
      if (!(await tidy()) && on()) {
        average();
        show(avg);
      }
      if (!on()) return null;
      await done();
      performance.mark('photo:done');
      return {
        gpu: Math.round(this.busy),
        cost: this.cost,
        n: Math.round(spent / n),
        most: rays,
        ev,
        W,
        H,
        tris: this.scene.count,
      };
    } finally {
      /* after the last step that may still use them */
      done().then(
        () => junk.forEach((b) => b.destroy()),
        () => {},
      );
    }
  }
  /* Measures how long the graphics card itself works on a step. The clock on the wall also counts
     the work of other programs. */
  watch() {
    const d = this.device;
    if (!d.features.has('timestamp-query')) return null;
    const w = (this.watches ??= []).pop() ?? {
      set: d.createQuerySet({ type: 'timestamp', count: 2 }),
      a: this.buffer(16, U.QUERY_RESOLVE | U.COPY_SRC, 'time'),
      b: this.buffer(16, U.COPY_DST | U.MAP_READ, 'time'),
    };
    return {
      writes: { querySet: w.set, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 },
      keep(e) {
        e.resolveQuerySet(w.set, 0, 2, w.a, 0);
        e.copyBufferToBuffer(w.a, 0, w.b, 0, 16);
      },
      read: async () => {
        await w.b.mapAsync(GPUMapMode.READ);
        const [x, y] = new BigUint64Array(w.b.getMappedRange());
        w.b.unmap();
        this.watches.push(w);
        /* some drivers start again from 0 */
        return y > x ? Number(y - x) / 1e6 : null;
      },
    };
  }
  close() {
    this.dead = true;
    this.device.destroy();
  }
}

/* The numbers in Frame, see shader.js */
function frameData(f, q, ev, lights) {
  const b = new ArrayBuffer(FRAME),
    v = new Float32Array(b),
    u = new Uint32Array(b);
  v.set(f.inv, 0);
  v.set([...f.eye, f.pixel], 16);
  v.set([...ev, 8], 20);
  v.set([...f.sun, f.sunSize], 24);
  v.set([...f.sunLight, f.sunLight.some((x) => x > 0) ? 1 : 0], 28);
  v.set([...f.back, f.plain ? 1 : 0], 32);
  v.set([f.turn, f.sky, f.skyMax, f.inside ? 1 : 0], 36);
  v.set([f.lens ?? 0, f.focus ?? 100, f.soft ?? -0.7, lights], 40);
  v.set([...f.right, 0, ...f.up, 0, ...f.ahead, f.outside ?? 1], 44);
  u.set([q.w, q.h, f.bounces ?? 7, 0], 56);
  return b;
}
