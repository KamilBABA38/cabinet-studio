import { inches, toInches, type Length } from './length';

const FEET = /^(\d+(?:\.\d+)?)\s*(?:'|ft\b)\s*-?\s*/i;
const MIXED = /^(\d+)(?:\s+|\s*-\s*)(\d+)\s*\/\s*(\d+)$/;
const FRACTION = /^(\d+)\s*\/\s*(\d+)$/;
const DECIMAL = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

/**
 * Parses what a designer types: `34 1/2`, `34-1/2"`, `2' 10 1/2"`, `34.5`, `876 mm`.
 * A bare number means inches. Returns `undefined` for anything it does not fully understand.
 */
export function parseLength(text: string): Length | undefined {
  const input = text.trim();

  const metric = /^(\d+(?:\.\d+)?)\s*(mm|cm)$/i.exec(input);
  if (metric) {
    const value = Number(metric[1]) * (metric[2]?.toLowerCase() === 'cm' ? 10 : 1);
    return toLength(value / 25.4);
  }

  const feetMatch = FEET.exec(input);
  const feet = feetMatch ? Number(feetMatch[1]) : 0;
  const rest = input
    .slice(feetMatch?.[0].length ?? 0)
    .replace(/\s*(?:"|in)$/i, '')
    .trim();
  if (rest === '') return feetMatch ? toLength(feet * 12) : undefined;

  const inchPart = parseInchPart(rest);
  return inchPart === undefined ? undefined : toLength(feet * 12 + inchPart);
}

function parseInchPart(text: string): number | undefined {
  const mixed = MIXED.exec(text);
  if (mixed) return addFraction(Number(mixed[1]), Number(mixed[2]), Number(mixed[3]));

  const fraction = FRACTION.exec(text);
  if (fraction) return addFraction(0, Number(fraction[1]), Number(fraction[2]));

  return DECIMAL.test(text) ? Number(text) : undefined;
}

function addFraction(whole: number, numerator: number, denominator: number): number | undefined {
  return denominator === 0 ? undefined : whole + numerator / denominator;
}

/** Input can be syntactically valid yet too large to represent; treat that as unparseable. */
function toLength(valueInInches: number): Length | undefined {
  try {
    return inches(valueInInches);
  } catch {
    return undefined;
  }
}

/** Formats as inches with a reduced fraction, rounded to the given denominator: `34 1/2"`. */
export function formatInches(length: Length, denominator: 8 | 16 | 32 | 64 = 16): string {
  const parts = Math.round(Math.abs(toInches(length)) * denominator);
  const sign = length < 0 && parts > 0 ? '-' : '';
  const whole = Math.floor(parts / denominator);
  let numerator = parts % denominator;
  if (numerator === 0) return `${sign}${String(whole)}"`;

  let reduced: number = denominator;
  while (numerator % 2 === 0) {
    numerator /= 2;
    reduced /= 2;
  }
  const fraction = `${String(numerator)}/${String(reduced)}`;
  return whole === 0 ? `${sign}${fraction}"` : `${sign}${String(whole)} ${fraction}"`;
}
