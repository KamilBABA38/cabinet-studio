/* What a customer's 3D link contains: the shapes and colours of the kitchen and nothing else. Every
   field is named here, so a new field of a project stays at home until somebody adds it. Never add
   prices, names, addresses, notes or cabinet codes. Pure and unit-tested. */
import { isMold, renew } from '../moldings.js';
import { isPicture } from '../materials.js';
import { returnSide } from '../returnpanel.js';

export const FORMAT = 1;
const ITEM =
  'id src type w h d x y z rot hinge cfg color cmat edge open pull slid show on side cut out knob hood band join bare'.split(
    ' ',
  );
/* How a molding goes around its ends and meets the next one. On other items `tr` is a name. */
const ENDS = ['rl', 'rr', 'tl', 'tr'];
const WALL = 'id ax ay bx by t h cap'.split(' ');
const ROOM = 'w d h top pts free'.split(' ');
const STYLE = 'door color counter handle hshape floor paint splash tile grout ftile fgrout'.split(
  ' ',
);
const OPTS = 'counter toe crown ctO ctT edge outside ceil'.split(' ');
const MAT = 'id kind src w ratio lay grout'.split(' ');

const pick = (o, keys) =>
  Object.fromEntries(keys.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]));

/* mats: the user's own photos (materials.js); boxes(item): the trays and racks in a cabinet, whose
   sizes come from the catalog, which the customer does not get */
export function shareable(P, mats, boxes = () => []) {
  const out = {
      v: FORMAT,
      room: pick(P.room, ROOM),
      walls: (P.walls || []).map((w) => pick(w, WALL)),
      items: P.items.map((i) => {
        const b = boxes(i),
          ret = returnSide(i, P.items);
        return {
          ...pick(i, ITEM),
          ...(isMold(i) &&
            pick(
              i,
              ENDS.filter((k) => Number.isFinite(i[k])),
            )),
          /* the side of a dishwasher panel, which is known by its code at home */
          ...(ret && { ret }),
          /* moldings are drawn by their code; of a cabinet only the ending M changes the drawing */
          code: isMold(i) ? i.code : /M$/.test(i.code) ? 'M' : '',
          ...(b.length && {
            boxes: b.map((q) => ({
              ...pick(q, ['kind', 'w', 'h', 'd', 'y']),
              code: /-2$/.test(q.code) ? '-2' : '',
            })),
          }),
        };
      }),
      style: pick(P.style, STYLE),
      opts: pick(P.opts, OPTS),
    },
    text = JSON.stringify(out);
  out.mats = [...mats].filter((m) => text.includes(`"u:${m.id}"`)).map((m) => pick(m, MAT));
  return out;
}

/* The same data as it comes back from the internet, or null when it is not a kitchen */
export function readShared(o) {
  const list = (a) => Array.isArray(a) && a.every((q) => q && typeof q === 'object'),
    fine = (q, keys) => keys.every((k) => Number.isFinite(q[k])),
    size = ['x', 'y', 'z', 'w', 'h', 'd'];
  if (o?.v !== FORMAT || !o.room || !o.style || !o.opts) return null;
  if (!list(o.items) || !list(o.walls) || !list(o.mats)) return null;
  if (!fine(o.room, ['w', 'd', 'h']) || !o.items.every((i) => fine(i, size))) return null;
  if (!o.walls.every((w) => fine(w, ['ax', 'ay', 'bx', 'by', 't']))) return null;
  renew(o.items);
  return {
    ...pick(o, ['room', 'walls', 'items', 'style', 'opts']),
    /* pictures come with the kitchen and never from another address */
    mats: o.mats.filter((m) => isPicture(m.src) && m.w > 0 && m.ratio > 0),
  };
}
