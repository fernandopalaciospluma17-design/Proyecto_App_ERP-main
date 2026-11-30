import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  obraId: { type: mongoose.Schema.Types.ObjectId, required: true },
  autorId: { type: mongoose.Schema.Types.ObjectId, required: true },
  tipo: { type: String, enum: ['avance', 'incidencia', 'instruccion', 'visita', 'clima', 'otro'], required: true },
  texto: { type: String, required: true, trim: true },
  fechaHecho: { type: Date, required: true },
  urlEvidencia: { type: String, default: '' }
}, { timestamps: true });
schema.index({ tenantId: 1, obraId: 1, fechaHecho: -1, _id: -1 });
export const BitacoraModel = mongoose.model('BitacoraObra', schema);
