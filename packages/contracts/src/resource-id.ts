import { z } from 'zod';

export const ResourceIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Identificador inválido')
});
export type ResourceIdParams = z.infer<typeof ResourceIdParamsSchema>;
