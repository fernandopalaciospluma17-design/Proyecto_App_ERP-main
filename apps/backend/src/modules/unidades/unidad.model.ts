import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  clave: { type: String, required: true, trim: true },
  nombre: { type: String, required: true, trim: true },
  decimales: { type: Number, required: true, min: 0, max: 4 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });
schema.index({ tenantId: 1, clave: 1 }, { unique: true });
export const UnidadModel = mongoose.model('UnidadMedida', schema);
