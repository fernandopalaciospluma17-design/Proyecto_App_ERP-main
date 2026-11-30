import { z } from 'zod';
import { add, d, div, mul, round2, round4, sum } from './money.js';
import { ResourceIdParamsSchema } from './resource-id.js';

const porcentaje = z.number().finite().min(0).max(100);
export const ApuParametrosSchema = z.object({
  herramientaPctMO: porcentaje, indirectoPct: porcentaje, financiamientoPct: porcentaje,
  utilidadPct: porcentaje, cargosAdicionalesPct: porcentaje
}).strict();
export const CalcularApuInputSchema = z.object({
  lineas: z.array(z.object({ insumoId: ResourceIdParamsSchema.shape.id, consumo: z.number().finite().positive().refine(value => d(value).decimalPlaces() <= 4, 'Máximo cuatro decimales.') }).strict()).min(1).max(500),
  parametros: ApuParametrosSchema
}).strict();
export const CrearConceptoSchema = z.object({
  clave: z.string().trim().min(1).max(40),
  descripcion: z.string().trim().min(1).max(500),
  unidadId: ResourceIdParamsSchema.shape.id,
  categoria: z.string().trim().max(100).default('')
}).strict();
export type ApuParametros = z.infer<typeof ApuParametrosSchema>;
export type ApuLinea = { tipo: 'material' | 'mano_obra' | 'maquinaria' | 'subcontrato'; consumo: number; costoUnitario: number };

export function calcularApu(lineas: ApuLinea[], parametros: ApuParametros) {
  const porTipo = (tipo: ApuLinea['tipo']) => sum(lineas.filter(linea => linea.tipo === tipo).map(linea => mul(linea.consumo, linea.costoUnitario)));
  const materiales = porTipo('material');
  const manoObra = porTipo('mano_obra');
  const herramienta = mul(manoObra, div(parametros.herramientaPctMO, 100));
  const directo = sum([materiales, manoObra, herramienta, porTipo('maquinaria'), porTipo('subcontrato')]);
  const indirecto = mul(directo, div(parametros.indirectoPct, 100));
  const baseFinanciamiento = add(directo, indirecto);
  const financiamiento = mul(baseFinanciamiento, div(parametros.financiamientoPct, 100));
  const baseUtilidad = add(baseFinanciamiento, financiamiento);
  const utilidad = mul(baseUtilidad, div(parametros.utilidadPct, 100));
  const baseCargos = add(baseUtilidad, utilidad);
  const cargos = mul(baseCargos, div(parametros.cargosAdicionalesPct, 100));
  return { costoDirecto: round4(directo), precioUnitario: round2(add(baseCargos, cargos)) };
}
