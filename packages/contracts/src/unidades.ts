import { z } from 'zod';
import { ResourceIdParamsSchema } from './resource-id.js';
import { d } from './money.js';

export const CreateUnidadSchema = z.object({
  clave: z.string().trim().min(1).max(20),
  nombre: z.string().trim().min(1).max(80),
  decimales: z.number().int().min(0).max(4)
}).strict();

export const ConfigurarInsumoSchema = z.object({
  unidadId: ResourceIdParamsSchema.shape.id,
  tipo: z.enum(['material', 'mano_obra', 'maquinaria', 'subcontrato']),
  costoReferencia: z.number().finite().nonnegative().refine(value => d(value).decimalPlaces() <= 4, 'Máximo cuatro decimales.')
}).strict();
