import { z } from 'zod';

export const BitacoraTipoSchema = z.enum(['avance', 'incidencia', 'instruccion', 'visita', 'clima', 'otro']);
export const CrearBitacoraSchema = z.object({
  tipo: BitacoraTipoSchema,
  texto: z.string().trim().min(1).max(5000),
  fechaHecho: z.coerce.date(),
  urlEvidencia: z.string().trim().max(2048).optional()
}).strict();
export const BitacoraQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  tipo: BitacoraTipoSchema.optional(),
  desde: z.coerce.date().optional(),
  hasta: z.coerce.date().optional()
}).strict().refine(value => !value.desde || !value.hasta || value.desde <= value.hasta, 'Rango de fechas inválido.');
