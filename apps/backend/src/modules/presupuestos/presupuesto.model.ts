import mongoose from 'mongoose';

const partida = new mongoose.Schema({
  conceptoId: { type: mongoose.Schema.Types.ObjectId, required: true },
  clave: { type: String, required: true }, descripcion: { type: String, required: true },
  unidadId: { type: mongoose.Schema.Types.ObjectId, required: true },
  apuId: { type: mongoose.Schema.Types.ObjectId, required: true }, apuVersion: { type: Number, required: true },
  cantidad: { type: Number, required: true }, precioUnitario: { type: Number, required: true }, importe: { type: Number, required: true }
}, { _id: false });
const schema = new mongoose.Schema({
  tenantId: { type: String, required: true }, obraId: { type: mongoose.Schema.Types.ObjectId, required: true },
  version: { type: Number, required: true }, estado: { type: String, enum: ['borrador', 'aprobado'], default: 'borrador' },
  partidas: { type: [partida], required: true }, ivaPct: { type: Number, required: true },
  subtotal: { type: Number, required: true }, iva: { type: Number, required: true }, total: { type: Number, required: true }
}, { timestamps: true });
schema.index({ tenantId: 1, obraId: 1, version: 1 }, { unique: true });
export const PresupuestoModel = mongoose.model('Presupuesto', schema);
