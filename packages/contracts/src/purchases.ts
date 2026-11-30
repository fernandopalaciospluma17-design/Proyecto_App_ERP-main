import { z } from 'zod';
import { ResourceIdParamsSchema } from './resource-id.js';

export const CreatePurchaseInputSchema = z.object({
  supplierId: ResourceIdParamsSchema.shape.id,
  expectedAt: z.coerce.date().optional(),
  items: z.array(z.object({ productId: ResourceIdParamsSchema.shape.id, quantity: z.number().int().positive().max(10000), unitCost: z.number().nonnegative() })).min(1).max(50)
});
export const UpdatePurchaseStatusSchema = z.object({ status: z.enum(['ordered', 'received', 'cancelled']) });
