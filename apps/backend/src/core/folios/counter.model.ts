import mongoose from 'mongoose';

const series = ['REQ', 'OC', 'REC', 'VAL', 'TRF', 'AJU', 'EST', 'SUB', 'ESU', 'POL-I', 'POL-E', 'POL-D', 'PAG', 'COB', 'RAY', 'FAC'] as const;
export type FolioSeries = typeof series[number];

const schema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  serie: { type: String, enum: series, required: true },
  anio: { type: Number, required: true },
  seq: { type: Number, required: true, min: 1 }
}, { versionKey: false });

schema.index({ tenantId: 1, serie: 1, anio: 1 }, { unique: true });
export const CounterModel = mongoose.model('Counter', schema, 'counters');
