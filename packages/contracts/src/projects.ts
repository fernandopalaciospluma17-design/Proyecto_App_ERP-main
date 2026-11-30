import { z } from 'zod';

export const CreateProjectInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  client: z.string().trim().max(120).default(''),
  description: z.string().trim().max(500).default(''),
  status: z.enum(['planned', 'active', 'completed', 'paused']).default('planned'),
  budget: z.number().nonnegative().max(100_000_000).default(0),
  progress: z.number().int().min(0).max(100).default(0),
  dueAt: z.coerce.date().optional()
});
export const UpdateProjectInputSchema = CreateProjectInputSchema.partial().refine((value) => Object.keys(value).length > 0);
