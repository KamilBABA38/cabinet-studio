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

export default defineConfig(({ mode }) => ({
  ...(mode === 'desktop' && {
    plugins: [noPrivateFiles],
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
    ],
  },
}));
