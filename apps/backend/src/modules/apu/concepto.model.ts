import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  clave: { type: String, required: true, trim: true },
  descripcion: { type: String, required: true, trim: true },
  unidadId: { type: mongoose.Schema.Types.ObjectId, required: true },
  categoria: { type: String, default: '' },
  ultimaVersion: { type: Number, default: 0 },
  apuVigenteId: { type: mongoose.Schema.Types.ObjectId, default: null },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });
schema.index({ tenantId: 1, clave: 1 }, { unique: true });
export const ConceptoModel = mongoose.model('ConceptoPU', schema);
