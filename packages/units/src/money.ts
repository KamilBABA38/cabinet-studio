declare const moneyBrand: unique symbol;
declare const rateBrand: unique symbol;

/** An amount in whole US cents. */
export type Money = number & { readonly [moneyBrand]: 'Money' };

/** A rate in millionths, so sales taxes such as 8.875% stay exact. */
export type Rate = number & { readonly [rateBrand]: 'Rate' };

const PER_ONE = 1_000_000;

export function cents(value: number): Money {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Money must be a safe integer of cents, got ${String(value)}`);
  }
  return (value + 0) as Money;
}

export function percent(value: number): Rate {
  const rate = Math.round(value * (PER_ONE / 100));
  if (!Number.isSafeInteger(rate) || rate < 0) {
    throw new RangeError(`Rate must be a non-negative percentage, got ${String(value)}`);
  }
  return rate as Rate;
}

export function addMoney(...values: readonly Money[]): Money {
  return cents(values.reduce<number>((sum, value) => sum + value, 0));
}

export function multiplyMoney(amount: Money, quantity: number): Money {
  if (!Number.isSafeInteger(quantity)) {
    throw new RangeError(`Quantity must be an integer, got ${String(quantity)}`);
  }
  return cents(amount * quantity);
}

/** Applies a rate, rounding half away from zero. BigInt keeps the product exact. */
export function applyRate(amount: Money, rate: Rate): Money {
  const product = BigInt(Math.abs(amount)) * BigInt(rate);
  const rounded = Number((product + BigInt(PER_ONE / 2)) / BigInt(PER_ONE));
  return cents(amount < 0 ? -rounded : rounded);
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function formatUsd(amount: Money): string {
  return usd.format(amount / 100);
}
