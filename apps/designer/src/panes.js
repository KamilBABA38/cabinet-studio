/* The two panels beside the drawing: the user drags the line next to one to make it wider or narrower.
   The app remembers it for all projects. */
const LIMITS = { lib: [196, 560], props: [216, 640] },
  /* the drawing never gets narrower than this */
  MAIN = 360;

export function panes(app, { get, set, changed }) {
  const size = { ...get() },
    width = (k) => app.querySelector('#' + k).getBoundingClientRect().width,
    show = () => {
      for (const k of Object.keys(LIMITS))
        if (size[k] > 0) app.style.setProperty(`--${k}`, size[k] + 'px');
        else app.style.removeProperty(`--${k}`);
      changed();
    },
    wide = (k, v) => {
      const other = width(k === 'lib' ? 'props' : 'lib'),
        [a, b] = LIMITS[k];
      size[k] = Math.round(Math.max(a, Math.min(b, app.clientWidth - other - MAIN, v)));
      show();
    };
  for (const k of Object.keys(LIMITS)) {
    const line = app.querySelector(`[data-pane=${k}]`),
      out = k === 'lib' ? 1 : -1;
    let from = null;
    line.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      e.preventDefault();
      line.setPointerCapture(e.pointerId);
      from = { x: e.clientX, w: width(k) };
    });
    line.addEventListener('pointermove', (e) => {
      if (from) wide(k, from.w + (e.clientX - from.x) * out);
    });
    for (const end of ['pointerup', 'pointercancel'])
      line.addEventListener(end, () => {
        if (from) set(size);
        from = null;
      });
    line.addEventListener('dblclick', () => {
      delete size[k];
      set(size);
      show();
    });
    line.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: -16, ArrowRight: 16 }[e.key];
      if (!by) return;
      e.preventDefault();
      e.stopPropagation();
      wide(k, width(k) + by * out);
      set(size);
    });
  }
  show();
}
