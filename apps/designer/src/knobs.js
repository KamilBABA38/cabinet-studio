/* Where the handle of a door is: near its top, in the middle or near its bottom. Pure and unit-tested. */
export const KNOBS = { top: 'Up', mid: 'Middle', bot: 'Down' };
/* A door that ends below this has its handle at the top: nobody bends down to open a wall cabinet that
   stands near the floor, such as the back of an island */
const LOW = 48;

/* knob on the item is what the user chose. usual: 'top' as on base cabinets, 'bot' as on wall cabinets;
   end: the top of the door, from the bottom of the item */
export const knobAt = (i, usual, end) =>
  Object.hasOwn(KNOBS, i.knob ?? '') ? i.knob : usual === 'bot' && i.z + end <= LOW ? 'top' : usual;

/* The middle of a handle of length l on a door from y up, h high; gap: from the end of the door */
export const knobY = (at, y, h, l, gap) =>
  at === 'top' ? y + h - l / 2 - gap : at === 'mid' ? y + h / 2 : y + l / 2 + gap;
