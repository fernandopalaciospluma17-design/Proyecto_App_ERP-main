import { describe, expect, it } from 'vitest';
import { calculateInvoiceTotals } from '../src/modules/sales/sales.service.js';

describe('calculateInvoiceTotals', () => {
  it('interpreta 0.16 como 16 por ciento', () => {
    expect(calculateInvoiceTotals([{ quantity: 2, unitPrice: 500, taxRate: 0.16 }])).toEqual({
      subtotal: 1000,
      impuestos: 160,
      total: 1160
    });
  });

  it('redondea importes monetarios a dos decimales', () => {
    expect(calculateInvoiceTotals([{ quantity: 3, unitPrice: 19.99, taxRate: 0.16 }])).toEqual({
      subtotal: 59.97,
      impuestos: 9.6,
      total: 69.57
    });
  });
});

describe('redondeo por renglón', () => {
  it('suma tres bases y tres importes de IVA redondeados por separado', () => {
    // En cada línea: 0.625 × 0.05 = 0.03125; IVA exacto 0.005.
    // Los importes finales de cada línea son 0.03 + 0.01 = 0.04.
    const items = Array.from({ length: 3 }, () => ({ quantity: 0.625, unitPrice: 0.05, taxRate: 0.16 }));
    expect(calculateInvoiceTotals(items)).toEqual({ subtotal: 0.09, impuestos: 0.03, total: 0.12 });
  });

  it('usa la cantidad y el precio de venta con la precisión del documento', () => {
    // 1.23455 → 1.2346; 100.005 → 100.01; base exacta 123.472346.
    expect(calculateInvoiceTotals([{ quantity: 1.23455, unitPrice: 100.005, taxRate: 0.16 }]))
      .toEqual({ subtotal: 123.47, impuestos: 19.76, total: 143.23 });
    expect(() => calculateInvoiceTotals([{ quantity: 0.00004, unitPrice: 1, taxRate: 0 }])).toThrow();
  });
});
