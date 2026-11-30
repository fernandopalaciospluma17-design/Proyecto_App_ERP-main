import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  nombre: { type: String, required: true, trim: true },
  tipo: { type: String, required: true, enum: ['central', 'obra'] },
  obraId: { type: mongoose.Schema.Types.ObjectId, default: null },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });
schema.index({ tenantId: 1, obraId: 1, nombre: 1 });
export const AlmacenModel = mongoose.model('Almacen', schema);
