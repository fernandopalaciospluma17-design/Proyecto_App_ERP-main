import { div, mul, round2, sum, type CrearPresupuestoInput } from '@erp/contracts';
import { AppError } from '../../core/errors/app-error.js';
import { withTransaction } from '../../core/database/transaction.helper.js';
import { AuditLogModel } from '../audit/audit.model.js';
import { ProjectModel } from '../projects/project.model.js';
import { ConceptoModel } from '../apu/concepto.model.js';
import { ApuModel } from '../apu/apu.model.js';
import { PresupuestoModel } from './presupuesto.model.js';

export async function crearPresupuesto(tenantId: string, obraId: string, input: CrearPresupuestoInput) {
  return withTransaction(async session => {
    const obra = await ProjectModel.findOneAndUpdate({ _id: obraId, tenantId }, { $inc: { ultimaVersionPresupuesto: 1 } }, { new: true, session }).lean();
    if (!obra) throw new AppError(404, 'Obra no encontrada.');
    const ids = input.partidas.map(item => item.conceptoId.toLowerCase());
    if (new Set(ids).size !== ids.length) throw new AppError(422, 'No repitas conceptos en el presupuesto.');
    const conceptos = await ConceptoModel.find({ tenantId, _id: { $in: ids }, isActive: true }).session(session).lean();
    const byId = new Map(conceptos.map(item => [String(item._id), item]));
    const apus = await ApuModel.find({ tenantId, _id: { $in: conceptos.map(item => item.apuVigenteId).filter(Boolean) } }).session(session).lean();
    const apuById = new Map(apus.map(item => [String(item._id), item]));
    const partidas = input.partidas.map(item => {
      const concepto = byId.get(item.conceptoId.toLowerCase());
      const apu = concepto?.apuVigenteId ? apuById.get(String(concepto.apuVigenteId)) : undefined;
      if (!concepto || !apu || String(apu.conceptoId) !== String(concepto._id)) throw new AppError(422, 'Todos los conceptos requieren un APU vigente.');
      return { conceptoId: concepto._id, clave: concepto.clave, descripcion: concepto.descripcion, unidadId: concepto.unidadId, apuId: apu._id, apuVersion: apu.version, cantidad: item.cantidad, precioUnitario: apu.precioUnitario, importe: round2(mul(item.cantidad, apu.precioUnitario)) };
    });
    const subtotal = round2(sum(partidas.map(item => item.importe)));
    const iva = round2(mul(subtotal, div(input.ivaPct, 100)));
    const total = round2(sum([subtotal, iva]));
    const [item] = await PresupuestoModel.create([{ tenantId, obraId, version: obra.ultimaVersionPresupuesto, partidas, ivaPct: input.ivaPct, subtotal, iva, total }], { session });
    if (!item) throw new AppError(500, 'No fue posible guardar el presupuesto.');
    return item;
  });
}

export async function aprobarPresupuesto(tenantId: string, obraId: string, id: string, actorId: string) {
  return withTransaction(async session => {
    const item = await PresupuestoModel.findOneAndUpdate({ _id: id, obraId, tenantId, estado: 'borrador' }, { $set: { estado: 'aprobado' } }, { new: true, session }).lean();
    if (!item) {
      const existing = await PresupuestoModel.exists({ _id: id, obraId, tenantId }).session(session);
      throw new AppError(existing ? 409 : 404, existing ? 'El presupuesto ya no está en borrador.' : 'Presupuesto no encontrado.');
    }
    await AuditLogModel.create([{ tenantId, userId: actorId, action: 'APROBAR', resource: `presupuesto/${id}`, timestamp: new Date(), statusCode: 200, changes: { before: { estado: 'borrador' }, after: { estado: 'aprobado' } } }], { session });
    return item;
  });
}
