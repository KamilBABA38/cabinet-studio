/* Colours for the walls, with plain names of our own. Pure and unit-tested. P.style.paint is one of
   these ids or any colour of the user, such as #aabbcc. The first four are as they always were. */
export const PAINTS = [
  ['white', 'White', '#f1efea', 'Whites'],
  ['pure', 'Bright white', '#fafaf8', 'Whites'],
  ['warmwhite', 'Warm white', '#f3ecdd', 'Whites'],
  ['cream', 'Cream', '#ecdfc4', 'Whites'],
  ['greige', 'Greige', '#d4cdc2', 'Neutrals'],
  ['softgreige', 'Soft greige', '#e3ddd2', 'Neutrals'],
  ['beige', 'Warm beige', '#d8c5a8', 'Neutrals'],
  ['lightgray', 'Light gray', '#d3d5d5', 'Neutrals'],
  ['warmgray', 'Warm gray', '#b5aea4', 'Neutrals'],
  ['mist', 'Mist', '#c0cad0', 'Colors'],
  ['paleblue', 'Pale blue', '#d2e0e7', 'Colors'],
  ['slateblue', 'Slate blue', '#6f8598', 'Colors'],
  ['navy', 'Navy', '#2c3b51', 'Colors'],
  ['moss', 'Moss', '#c0c8b6', 'Colors'],
  ['sage', 'Sage green', '#9dab90', 'Colors'],
  ['forest', 'Deep green', '#3c5145', 'Colors'],
  ['clay', 'Clay', '#c49a80', 'Colors'],
  ['softblack', 'Soft black', '#303134', 'Colors'],
];
export const isColor = (v) => typeof v === 'string' && /^#[\da-f]{6}$/i.test(v);
/* The paint of P.style.paint: [id, name, colour] */
export const paintOf = (v) =>
  isColor(v) ? [v, 'Custom color', v.toLowerCase()] : (PAINTS.find((p) => p[0] === v) ?? PAINTS[0]);
