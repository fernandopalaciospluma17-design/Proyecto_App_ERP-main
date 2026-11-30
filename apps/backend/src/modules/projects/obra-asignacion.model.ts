import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  obraId: { type: mongoose.Schema.Types.ObjectId, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  rolEnObra: { type: String, required: true, trim: true }
}, { timestamps: true });
schema.index({ tenantId: 1, obraId: 1, userId: 1 }, { unique: true });
schema.index({ tenantId: 1, userId: 1, obraId: 1 });
export const ObraAsignacionModel = mongoose.model('ObraAsignacion', schema);
