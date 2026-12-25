import { rows } from './stones.js';

self.onmessage = ({ data }) => {
  const a = rows(...data);
  self.postMessage(a, { transfer: [a.buffer] });
};
