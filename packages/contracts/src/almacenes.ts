import { z } from 'zod';
import { ResourceIdParamsSchema } from './resource-id.js';

export const CrearAlmacenSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('central'), nombre: z.string().trim().min(1).max(120) }).strict(),
  z.object({ tipo: z.literal('obra'), nombre: z.string().trim().min(1).max(120), obraId: ResourceIdParamsSchema.shape.id }).strict()
]);
