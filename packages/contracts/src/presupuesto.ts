import { z } from 'zod';
import { d } from './money.js';
import { ResourceIdParamsSchema } from './resource-id.js';

export const CrearPresupuestoSchema = z.object({
  partidas: z.array(z.object({
    conceptoId: ResourceIdParamsSchema.shape.id,
    cantidad: z.number().finite().positive().refine(value => d(value).decimalPlaces() <= 4, 'Máximo cuatro decimales.')
  }).strict()).min(1).max(100),
  ivaPct: z.number().finite().min(0).max(100)
}).strict();
export type CrearPresupuestoInput = z.infer<typeof CrearPresupuestoSchema>;
