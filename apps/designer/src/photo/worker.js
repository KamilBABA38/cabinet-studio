import { pack } from './pack.js';

self.onmessage = ({ data }) => {
  try {
    const r = pack(data);
    self.postMessage(r, { transfer: [r.nodes.buffer, r.tris.buffer, r.info.buffer] });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
