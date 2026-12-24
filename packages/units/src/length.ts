declare const lengthBrand: unique symbol;

/**
 * A length as a whole number of nanometres.
 *
 * Nanometres are the coarsest decimal unit that represents both 1/64" (396,875 nm) and any
 * millimetre hardware dimension exactly, so sums never accumulate floating point error.
 */
export type Length = number & { readonly [lengthBrand]: 'Length' };

const NM_PER_INCH = 25_400_000;
const NM_PER_MM = 1_000_000;
const NM_PER_METRE = 1_000_000_000;

/** Wraps a raw nanometre count, for example one read from a file. */
export function lengthFromNanometres(value: number): Length {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Length must be a safe integer of nanometres, got ${String(value)}`);
  }
  // Adding 0 turns -0 into 0, so equal lengths are also identical values.
  return (value + 0) as Length;
}

export const ZERO_LENGTH: Length = lengthFromNanometres(0);

export function inches(value: number): Length {
  return lengthFromNanometres(Math.round(value * NM_PER_INCH));
}

export function millimetres(value: number): Length {
  return lengthFromNanometres(Math.round(value * NM_PER_MM));
}

export function toInches(value: Length): number {
  return value / NM_PER_INCH;
}

export function toMillimetres(value: Length): number {
  return value / NM_PER_MM;
}

export function toMetres(value: Length): number {
  return value / NM_PER_METRE;
}

export function addLengths(...values: readonly Length[]): Length {
  return lengthFromNanometres(values.reduce<number>((sum, value) => sum + value, 0));
}

export function subtractLengths(a: Length, b: Length): Length {
  return lengthFromNanometres(a - b);
}
