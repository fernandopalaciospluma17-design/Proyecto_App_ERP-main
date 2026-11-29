import { Decimal } from 'decimal.js';

const MoneyDecimal = Decimal.clone({ precision: 64, rounding: Decimal.ROUND_HALF_UP });
type Value = Decimal.Value;

export function d(value: Value): Decimal {
  const decimal = new MoneyDecimal(value);
  if (!decimal.isFinite()) throw new RangeError('Se requiere un valor decimal finito.');
  return decimal;
}

export const add = (a: Value, b: Value) => d(a).plus(d(b));
export const sub = (a: Value, b: Value) => d(a).minus(d(b));
export const mul = (a: Value, b: Value) => d(a).times(d(b));

export function div(a: Value, b: Value): Decimal {
  const divisor = d(b);
  if (divisor.isZero()) throw new RangeError('El divisor debe ser distinto de cero.');
  return d(a).dividedBy(divisor);
}

function roundedNumber(value: Value, places: number): number {
  const rounded = d(value).toDecimalPlaces(places);
  const number = rounded.toNumber();
  if (!Number.isFinite(number)) throw new RangeError('El resultado excede el rango numérico.');
  return rounded.isZero() ? 0 : number;
}

export const round2 = (value: Value) => roundedNumber(value, 2);
export const round4 = (value: Value) => roundedNumber(value, 4);

export function sum(values: Iterable<Value>): Decimal {
  let total = d(0);
  for (const value of values) total = add(total, value);
  return total;
}

// La tasa se expresa como fracción, por ejemplo 0.16 para el IVA del 16 %.
export const pct = (base: Value, rate: Value) => mul(base, rate);
export const eq = (a: Value, b: Value) => sub(a, b).abs().lte('0.005');
