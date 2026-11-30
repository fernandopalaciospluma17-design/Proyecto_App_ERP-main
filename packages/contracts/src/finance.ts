import { z } from 'zod';

export const CreateCashMovementInputSchema = z.object({
  type: z.enum(['income', 'expense']),
  category: z.string().trim().min(2).max(60),
  concept: z.string().trim().min(3).max(180),
  amount: z.number().positive().max(100_000_000),
  occurredAt: z.coerce.date()
});
