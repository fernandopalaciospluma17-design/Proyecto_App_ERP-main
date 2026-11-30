import { z } from 'zod';
import { ResourceIdParamsSchema } from './resource-id.js';

export const CreateObraAsignacionSchema = z.object({
  userId: ResourceIdParamsSchema.shape.id,
  rolEnObra: z.string().trim().min(1).max(100)
});
