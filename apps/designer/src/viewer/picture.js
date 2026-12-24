/* What the customer sees: first the plain 3D view, after a moment the kitchen in its real light
   (lit.js), and a photo when they stand still (still.js). */
import * as T from 'three';
import { howFine } from './effort.js';
import { Lit } from './lit.js';
import { Still } from './still.js';

const files = import.meta.glob('./media/*', { query: '?url', import: 'default', eager: true }),
  media = (name) => files[`./media/${name}`];

const sky = () =>
  new T.TextureLoader().loadAsync(media('sky.webp')).then((t) => {
    /* the first line of the picture is straight up */
    t.flipY = false;
    t.wrapS = T.RepeatWrapping;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  });

/* The name of the graphics card, or nothing when it cannot keep light in a picture */
function card(r) {
  const gl = r.getContext(),
    x = gl.getExtension('WEBGL_debug_renderer_info');
  return ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some((e) => gl.getExtension(e))
    ? String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    : '';
}

/* After this long the customer sees the plain 3D view until the light is there */
const PATIENCE = 12000;

/* V: the 3D view, host: the element it is drawn in, P: the kitchen. document.body.dataset.light: 'on'
   while the picture gets finer, then 'done'; 'off' in the plain 3D view. */
export async function openPicture(V, host, P) {
  const own = V.own,
    say = (state) => (document.body.dataset.light = state);
  own.media = media;
  /* nothing to see yet: preparing the plain 3D view as well would only take time */
  own.paint = () => {};
  V.attach(host);
  const still = new Still(own, host, media('noise.tza')),
    how = howFine(card(own.renderer), matchMedia('(pointer: coarse)').matches);
  let lit = null,
    touched = 0,
    shown;
  const ready = new Promise((ok) => (shown = ok)),
    plain = (e) => {
      if (e) console.warn('light', e);
      still.stop();
      lit = null;
      own.paint = null;
      say('off');
      shown();
    };
  const touch = () => (touched = performance.now());
  for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown'])
    addEventListener(e, touch, { passive: true, capture: true });
  const beat = () => {
    if (!lit) return;
    requestAnimationFrame(beat);
    try {
      if (lit.step(performance.now() - touched < 250)) {
        own.paint = (c) => {
          lit.paint(c);
          still.seen(c);
        };
        shown();
        own.draw();
        say('on');
      }
    } catch (e) {
      plain(e);
      own.draw();
      return;
    }
    if (lit.done && lit.smooth(own.camera)) say('done');
    still.tick(lit);
  };
  const start = async () => {
    const picture = await sky();
    lit = new Lit(own, picture, how);
    await lit.open(P.room);
    beat();
  };
  if (how)
    start().catch((e) => {
      plain(e);
      own.draw();
    });
  else plain();
  await Promise.race([ready, new Promise((ok) => setTimeout(ok, PATIENCE))]);
  if (!lit?.ready) {
    own.paint = null;
    say('off');
  }
  own.draw();
  globalThis.kitchen = Object.assign(V, { lit: () => lit });
  return {
    change(pairs) {
      if (lit?.ready) say('on');
      lit?.change(pairs);
      still.changed();
      own.draw();
    },
  };
}
