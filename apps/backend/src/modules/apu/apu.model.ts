import mongoose from 'mongoose';

const linea = new mongoose.Schema({
  insumoId: { type: mongoose.Schema.Types.ObjectId, required: true },
  tipo: { type: String, required: true },
  consumo: { type: Number, required: true },
  costoUnitarioSnap: { type: Number, required: true }
}, { _id: false });
const schema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  conceptoId: { type: mongoose.Schema.Types.ObjectId, required: true },
  version: { type: Number, required: true },
  lineas: { type: [linea], required: true },
  parametros: {
    herramientaPctMO: { type: Number, required: true }, indirectoPct: { type: Number, required: true },
    financiamientoPct: { type: Number, required: true }, utilidadPct: { type: Number, required: true },
    cargosAdicionalesPct: { type: Number, required: true }
  },
  costoDirecto: { type: Number, required: true },
  precioUnitario: { type: Number, required: true }
}, { timestamps: true });
schema.index({ tenantId: 1, conceptoId: 1, version: 1 }, { unique: true });
export const ApuModel = mongoose.model('APU', schema);
