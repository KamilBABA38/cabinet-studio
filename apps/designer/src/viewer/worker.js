/* Cuts the shapes of the kitchen beside the page, so that it stays usable. See charts.js. */
import { shape } from './charts.js';

onmessage = ({ data: { id, meshes, fine } }) => {
  const p = shape(meshes, fine);
  postMessage(
    { id, p },
    Object.values(p)
      .filter((a) => ArrayBuffer.isView(a))
      .map((a) => a.buffer),
  );
};
