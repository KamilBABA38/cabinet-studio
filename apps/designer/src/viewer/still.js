/* The photo on the page of a customer: when they stand still inside the kitchen, the photo engine of the
   app (photo/tracer.js) makes a photo of exactly what they see, in the same light, and it fades in
   over the live picture. At the first touch it is gone. Only where the browser has WebGPU; everybody
   else keeps the live picture. */
import * as T from 'three';
import { openTracer } from '../photo/tracer.js';
import { effort } from './effort.js';

/* milliseconds without a touch before a photo starts, and how long it may take to show something */
const REST = 700,
  LIMIT = 25000;

/* media/sky.webp as the photo engine wants it: half floats, see SKY in shaders.js */
function heaven(image) {
  const c = document.createElement('canvas'),
    half = Uint16Array.from({ length: 256 }, (_, v) =>
      T.DataUtils.toHalfFloat((v / 255) ** 2 * 12),
    );
  c.width = image.width;
  c.height = image.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const from = g.getImageData(0, 0, c.width, c.height).data,
    data = new Uint16Array(from.length);
  for (let i = 0; i < from.length; i++) data[i] = i % 4 === 3 ? 0x3c00 : half[from[i]];
  return { uuid: 'sky', image: { data, width: c.width, height: c.height } };
}

export class Still {
  /* own: what view3d.js gives the page of a customer; host: the element of the 3D view;
     weights: address of the numbers of the noise filter */
  constructor(own, host, weights) {
    Object.assign(this, { own, host, weights });
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.off = !navigator.gpu || !!navigator.connection?.saveData;
    this.since = performance.now();
    this.version = 0;
    this.at = '';
    this.down = new Set();
    addEventListener('pointerdown', (e) => {
      this.down.add(e.pointerId);
      this.stop();
    });
    for (const k of ['pointerup', 'pointercancel'])
      addEventListener(k, (e) => {
        this.down.delete(e.pointerId);
        this.since = performance.now();
      });
    for (const k of ['wheel', 'keydown', 'resize']) addEventListener(k, () => this.stop());
    addEventListener('visibilitychange', () => this.stop());
  }
  /* The live picture was drawn from here */
  seen(cam) {
    const at = [...cam.matrixWorld.elements, ...cam.projectionMatrix.elements]
      .map((v) => v.toFixed(4))
      .join();
    if (at === this.at) return;
    this.at = at;
    this.stop();
  }
  /* Something in the kitchen changed */
  changed() {
    this.version++;
    this.stop();
  }
  stop() {
    this.since = performance.now();
    this.job = null;
    this.canvas?.remove();
    this.canvas = null;
    delete document.body.dataset.photo;
  }
  engine() {
    return (this.tracer ??= openTracer(this.touch, this.weights)
      .then((t) => {
        t?.filter();
        return t;
      })
      .catch((e) => {
        console.warn('photo engine', e);
        return null;
      }));
  }
  /* Called for every frame. lit: the live picture, when all its light is there */
  tick(lit) {
    if (this.off || this.job || !lit.done || !this.own.within(this.own.camera.position)) return;
    this.engine();
    if (this.down.size || document.hidden || performance.now() - this.since < REST) return;
    const my = (this.job = {});
    this.take(lit, my).catch((e) => {
      console.warn('photo', e);
      this.off = true;
      if (this.job === my) this.stop();
    });
  }
  async take(lit, my) {
    const { own, host } = this,
      live = () => this.job === my,
      t = await this.engine();
    if (!t || t.dead) {
      this.off = true;
      return;
    }
    if (!live()) return;
    const c = own.camera.clone(),
      canvas = document.createElement('canvas'),
      late = setTimeout(() => {
        /* too slow for this: the live picture stays */
        if (!live() || canvas.isConnected) return;
        this.off = true;
        this.stop();
      }, LIMIT),
      show = () => {
        if (!live() || canvas.isConnected) return;
        canvas.className = 'photo';
        this.canvas = canvas;
        host.append(canvas);
        document.body.dataset.photo = 'on';
      };
    this.sky ??= heaven(lit.sky.image);
    try {
      const done = await own.expose(
        t,
        {
          c,
          canvas,
          q: effort(host.clientWidth, host.clientHeight, devicePixelRatio, this.touch),
          night: false,
          inside: true,
          hdr: this.sky,
          stage: lit.stage,
          light: { ...lit.lamps, lights: lit.lights },
          key: `${this.version} `,
          ev: lit.shared.ev.value.toArray(),
        },
        (_, __, filtered) => filtered && show(),
        live,
      );
      if (t.dead) this.off = true;
      if (!done || !live()) return;
      show();
      document.body.dataset.photo = 'done';
    } finally {
      clearTimeout(late);
    }
  }
}
