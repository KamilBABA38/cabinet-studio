/* Saved 3D views. Only the camera is saved, in the 3D scene's inches: x to the right, y up, z to the
   front. The pictures are always made new from the kitchen as it is now. */

const point = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
const round = (n) => Math.round(n * 1e3) / 1e3;

/* "View 1", "View 2" and so on, skipping names that are taken */
export function nextName(views) {
  let n = views.length + 1;
  while (views.some((v) => v.name === `View ${n}`)) n++;
  return `View ${n}`;
}

/* The part of a view that comes from the camera */
export const cameraOf = ({ pos, target, fov, asp }) => ({
  pos: pos.map(round),
  target: target.map(round),
  fov: round(fov),
  asp: round(asp),
});

/* Views from a file: leaves out what is not a view, so that a damaged file still opens */
export function readViews(list) {
  return (Array.isArray(list) ? list : [])
    .filter((v) => v && point(v.pos) && point(v.target) && v.fov > 0 && v.fov < 180)
    .map((v, n) => ({
      id: String(v.id ?? n),
      name: String(v.name || `View ${n + 1}`),
      ...cameraOf({ ...v, asp: v.asp > 0 ? v.asp : 1 }),
      quote: v.quote !== false,
    }));
}

/* The same places after the origin of the plan moved by (x, y) */
export const moveViews = (views, x, y) =>
  views.map((v) => ({
    ...v,
    pos: [v.pos[0] - x, v.pos[1], v.pos[2] - y],
    target: [v.target[0] - x, v.target[1], v.target[2] - y],
  }));

/* Upright angle of view for a picture of shape `asp` (width / height). On a wider screen it opens
   up, so that the picture shows everything that was in sight when the view was saved. */
export function pictureFov(view, asp) {
  if (!(view.asp > asp)) return view.fov;
  const k = Math.tan((view.fov * Math.PI) / 360) * (view.asp / asp);
  return (Math.atan(k) * 360) / Math.PI;
}

/* Which of n pictures fills the width of the page; the others stand in pairs. With a photo above
   them the pairs come first, because there is no room for a second large picture on that page. */
export const largePicture = (n, photo) => (n % 2 ? (photo ? n - 1 : 0) : -1);
