import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const source = (name) => fileURLToPath(new URL(`src/${name}`, import.meta.url));

/** `vite build --mode desktop` makes the page for apps/desktop: of the private files it may contain
 *  only the prices. */
const noPrivateFiles = {
  name: 'no-private-files',
  load(id) {
    if (/[\\/]private[\\/](?!linecraft-prices\.txt(\?|$))/.test(id))
      this.error(`The desktop app must not contain ${id}`);
  },
};

/** `vite build --mode viewer` makes the page that customers open, for the internet. No private file may
 *  be in it, and of core.js only what draws a kitchen: without the statements that start the app,
 *  everything that they used falls away. */
const onlyToLookAt = {
  name: 'only-to-look-at',
  load(id) {
    if (/[\\/]private[\\/]/.test(id)) this.error(`The customer page must not contain ${id}`);
  },
  transform(code, id) {
    /* a file that nothing is used from is left out completely */
    const moduleSideEffects = !/[\\/]src[\\/](?!view3d\.js|viewer[\\/])/.test(id);
    if (!/[\\/]src[\\/]core\.js$/.test(id)) return { code, map: null, moduleSideEffects };
    let out = code;
    for (const { type, start, end } of this.parse(code).body.toReversed())
      if (['ExpressionStatement', 'IfStatement', 'BlockStatement'].includes(type))
        out = out.slice(0, start) + out.slice(end);
    return { code: out, map: null, moduleSideEffects };
  },
  generateBundle(_, bundle) {
    this.emitFile({
      type: 'asset',
      fileName: '_headers',
      source:
        '/*\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n',
    });
    /* only the plan reader uses it */
    for (const name of Object.keys(bundle)) if (/pdf\.worker/.test(name)) delete bundle[name];
    const not =
      /[\\/]src[\\/](linecraft|private-data[^\\/]*|seed|costs|orderlist|stock|stockroom|backup|plan\w*|renders|slides[\\/]\w+|links[\\/](client|window|worker))\.js$/;
    for (const file of Object.values(bundle))
      for (const [id, { renderedLength }] of Object.entries(file.modules ?? {}))
        if (renderedLength && not.test(id)) this.error(`The customer page must not contain ${id}`);
  },
};

/**
 * pdf.js loads these by name when a scanned PDF needs them. They are the versions without
 * WebAssembly, which the security policy of the desktop app does not allow.
 */
const pdfDecoders = {
  name: 'pdf-decoders',
  files: ['jbig2_nowasm_fallback.js', 'openjpeg_nowasm_fallback.js'],
  read: (name) => readFileSync(new URL(`node_modules/pdfjs-dist/wasm/${name}`, import.meta.url)),
  configureServer(server) {
    server.middlewares.use('/pdf', (req, res, next) => {
      const name = pdfDecoders.files.find((f) => req.url.split('?')[0] === `/${f}`);
      if (!name) return next();
      res.setHeader('content-type', 'text/javascript');
      res.end(pdfDecoders.read(name));
    });
  },
  generateBundle() {
    for (const name of pdfDecoders.files)
      this.emitFile({ type: 'asset', fileName: `pdf/${name}`, source: pdfDecoders.read(name) });
  },
};

export default defineConfig(({ mode }) => ({
  plugins:
    mode === 'viewer'
      ? [onlyToLookAt]
      : [pdfDecoders, ...(mode === 'desktop' ? [noPrivateFiles] : [])],
  ...(mode === 'viewer' && {
    root: fileURLToPath(new URL('viewer', import.meta.url)),
    publicDir: fileURLToPath(new URL('public', import.meta.url)),
    resolve: {
      alias: [{ find: /^\.\/private-data\.js$/, replacement: source('viewer/private-data.js') }],
    },
  }),
  ...(mode === 'desktop' && {
    resolve: {
      alias: [
        { find: /^\.\/private-data\.js$/, replacement: source('private-data.desktop.js') },
        { find: /^\.\/seed\.js$/, replacement: source('seed.desktop.js') },
      ],
    },
  }),
  // The 3D and rendering libraries are larger than Vite's default 500 kB warning limit.
  build: {
    chunkSizeWarningLimit: 3000,
    target: 'es2022',
    ...(mode === 'viewer' && {
      outDir: fileURLToPath(new URL('dist/viewer', import.meta.url)),
      emptyOutDir: true,
    }),
  },
  optimizeDeps: {
    // Loaded on demand. Listing them stops Vite from finding them mid-render and reloading the page.
    include: [
      'three',
      'three/examples/jsm/controls/OrbitControls.js',
      'three/examples/jsm/geometries/RoundedBoxGeometry.js',
      'three/examples/jsm/loaders/GLTFLoader.js',
      'three/examples/jsm/loaders/RGBELoader.js',
      'three-gpu-pathtracer/build/index.module.js',
      'oidn-web/dist/oidn.js',
      'pdfjs-dist/legacy/build/pdf.min.mjs',
    ],
  },
}));
