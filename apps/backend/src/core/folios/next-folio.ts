import mongoose, { type ClientSession } from 'mongoose';
import { CounterModel, type FolioSeries } from './counter.model.js';

const yearFormat = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'America/Mexico_City' });

export async function nextFolio(tenantId: string, serie: FolioSeries, session: ClientSession): Promise<string> {
  if (!session.inTransaction()) throw new Error('La asignación de folio requiere una transacción activa.');
  const anio = Number(yearFormat.format(new Date()));
  try {
    const counter = await CounterModel.findOneAndUpdate(
      { tenantId, serie, anio }, { $inc: { seq: 1 } },
      { upsert: true, new: true, session }
    ).select('seq').lean().orFail();
    if (!Number.isSafeInteger(counter.seq) || counter.seq < 1) throw new Error('Secuencia de folio fuera de rango.');
    return `${serie}-${anio}-${String(counter.seq).padStart(6, '0')}`;
  } catch (error) {
    // Dos transacciones pueden intentar insertar el primer contador de la misma serie.
    // El reintento debe repetir la transacción completa con una instantánea nueva.
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000 &&
        error.keyValue?.tenantId === tenantId && error.keyValue?.serie === serie && error.keyValue?.anio === anio) {
      error.addErrorLabel('TransientTransactionError');
    }
    throw error;
  }
}
