import './seed.js';
import { K, engineFailed } from './core.js';

/* The 3D engine is large, so the rest of the app starts without waiting for it. */
K.ready = import('./view3d.js').catch((error) => {
  console.error(error);
  K.failed = true;
  engineFailed();
});
