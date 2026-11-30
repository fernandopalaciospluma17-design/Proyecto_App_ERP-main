import { z } from 'zod';

const roleSchema = z.enum(['admin', 'sales', 'accounting', 'purchasing', 'projects']);
export const CreateTeamUserInputSchema = z.object({ name: z.string().trim().min(2).max(100), email: z.string().trim().email().transform((value) => value.toLowerCase()), password: z.string().min(10).max(128), role: roleSchema });
export const UpdateTeamUserInputSchema = z.object({ role: roleSchema.optional(), isActive: z.boolean().optional() }).refine((value) => Object.keys(value).length > 0);
