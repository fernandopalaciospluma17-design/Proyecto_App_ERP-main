import { describe, expect, it } from 'vitest';
import { add, d, div, eq, mul, pct, round2, round4, sub, sum } from '@erp/contracts';

describe('aritmética decimal D-07', () => {
  it('conserva precisión hasta el importe final', () => {
    expect(add(0.1, 0.2).toString()).toBe('0.3');
    expect(sub('0.3', 0.1).toString()).toBe('0.2');
    expect(round2(mul(div(1, 3), 3))).toBe(1);
    expect(round2(sum([d('0.004'), '0.004', 0.004]))).toBe(0.01);
    expect(round2(sum([]))).toBe(0);
    expect(round2(pct(125, 0.16))).toBe(20);
  });

  it('redondea las mitades hacia afuera de cero a dos y cuatro decimales', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(-1.005)).toBe(-1.01);
    expect(round4('1.23445')).toBe(1.2345);
    expect(round4('-1.23444')).toBe(-1.2344);
    expect(round2('-0.004')).toBe(0);
  });

  it('incluye ambos extremos de la tolerancia de medio centavo', () => {
    expect(eq('10.005', 10)).toBe(true);
    expect(eq('9.995', 10)).toBe(true);
    expect(eq('10.00501', 10)).toBe(false);
    expect(eq('9.99499', 10)).toBe(false);
  });

  it('rechaza entradas no finitas y división entre cero', () => {
    expect(() => d(Infinity)).toThrow();
    expect(() => round2(NaN)).toThrow();
    expect(() => div(1, 0)).toThrow();
  });
});
