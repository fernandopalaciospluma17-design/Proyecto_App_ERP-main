import type mongoose from 'mongoose';
import { calcularApu, type ApuLinea, type ApuParametros } from '@erp/contracts';
import { AppError } from '../../core/errors/app-error.js';
import { withTransaction } from '../../core/database/transaction.helper.js';
import { ProductModel } from '../inventory/product.model.js';
import { ConceptoModel } from './concepto.model.js';
import { ApuModel } from './apu.model.js';

type Input = { lineas: { insumoId: string; consumo: number }[]; parametros: ApuParametros };

export async function resolverLineas(tenantId: string, input: Input, session?: mongoose.ClientSession) {
  const query = ProductModel.find({ tenantId, isActive: { $ne: false }, _id: { $in: input.lineas.map(linea => linea.insumoId) } });
  if (session) query.session(session);
  const products = await query.lean();
  const byId = new Map(products.map(product => [String(product._id), product]));
  return input.lineas.map(linea => {
    const product = byId.get(linea.insumoId.toLowerCase());
    if (!product || !product.unidadId || !product.tipo || product.costoReferencia == null) throw new AppError(422, 'Hay insumos inexistentes o sin configurar.');
    return { insumoId: product._id, tipo: product.tipo as ApuLinea['tipo'], consumo: linea.consumo, costoUnitarioSnap: product.costoReferencia };
  });
}

export async function calcular(tenantId: string, input: Input) {
  const lineas = await resolverLineas(tenantId, input);
  return calcularApu(lineas.map(linea => ({ ...linea, costoUnitario: linea.costoUnitarioSnap })), input.parametros);
}

export async function crearVersion(tenantId: string, conceptoId: string, input: Input) {
  return withTransaction(async session => {
    const concepto = await ConceptoModel.findOneAndUpdate({ _id: conceptoId, tenantId, isActive: true }, { $inc: { ultimaVersion: 1 } }, { new: true, session }).lean();
    if (!concepto) throw new AppError(404, 'Concepto no encontrado.');
    const lineas = await resolverLineas(tenantId, input, session);
    const totales = calcularApu(lineas.map(linea => ({ ...linea, costoUnitario: linea.costoUnitarioSnap })), input.parametros);
    const [apu] = await ApuModel.create([{ tenantId, conceptoId, version: concepto.ultimaVersion, lineas, parametros: input.parametros, ...totales }], { session });
    if (!apu) throw new AppError(500, 'No fue posible guardar el análisis.');
    return apu;
  });
}

export async function activarVersion(tenantId: string, conceptoId: string, apuId: string) {
  return withTransaction(async session => {
    if (!await ApuModel.exists({ _id: apuId, tenantId, conceptoId }).session(session)) throw new AppError(404, 'Versión de APU no encontrada.');
    const concepto = await ConceptoModel.findOneAndUpdate({ _id: conceptoId, tenantId, isActive: true }, { $set: { apuVigenteId: apuId } }, { new: true, session }).lean();
    if (!concepto) throw new AppError(404, 'Concepto no encontrado.');
    return concepto;
  });
}
