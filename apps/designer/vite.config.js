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
  plugins: [pdfDecoders, ...(mode === 'desktop' ? [noPrivateFiles] : [])],
  ...(mode === 'desktop' && {
    resolve: {
      alias: [
        { find: /^\.\/private-data\.js$/, replacement: source('private-data.desktop.js') },
        { find: /^\.\/seed\.js$/, replacement: source('seed.desktop.js') },
      ],
    },
  }),
  // The 3D and rendering libraries are larger than Vite's default 500 kB warning limit.
  build: { chunkSizeWarningLimit: 3000, target: 'es2022' },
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
