import { defineConfig } from 'vite';

export default defineConfig({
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
});
