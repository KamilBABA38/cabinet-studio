import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // three.js alone is larger than Vite's default 500 kB warning limit.
  build: { chunkSizeWarningLimit: 1500 },
});
