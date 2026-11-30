import { describe, expect, it } from 'vitest';
import { calcularApu, CalcularApuInputSchema, mul, round2 } from '@erp/contracts';

describe('cálculo provisional de APU', () => {
  it('reproduce el caso de concreto y el importe de la partida', () => {
    const result = calcularApu([
      { tipo: 'material', consumo: 0.35, costoUnitario: 3200 },
      { tipo: 'material', consumo: 0.55, costoUnitario: 380 },
      { tipo: 'material', consumo: 0.7, costoUnitario: 420 },
      { tipo: 'mano_obra', consumo: 0.8, costoUnitario: 520 },
      { tipo: 'maquinaria', consumo: 0.4, costoUnitario: 95 }
    ], { herramientaPctMO: 3, indirectoPct: 10, financiamientoPct: 1.5, utilidadPct: 8, cargosAdicionalesPct: 0.5 });
    expect(result).toEqual({ costoDirecto: 2089.48, precioUnitario: 2532.13 });
    expect(round2(mul(120.5, result.precioUnitario))).toBe(305121.67);
  });
  it('rechaza cantidades con más de cuatro decimales', () => {
    expect(CalcularApuInputSchema.safeParse({ lineas: [{ insumoId: '0123456789abcdef01234567', consumo: 0.12345 }], parametros: { herramientaPctMO: 0, indirectoPct: 0, financiamientoPct: 0, utilidadPct: 0, cargosAdicionalesPct: 0 } }).success).toBe(false);
  });
});
