import { PaginationQuerySchema } from '@erp/contracts';
import { ValidationError } from '../errors/app-error.js';

const pageQuery = PaginationQuerySchema.pick({ page: true, limit: true });

export function readPage(query: unknown) {
  const result = pageQuery.safeParse(query);
  if (!result.success) throw new ValidationError('La página debe ser positiva y el límite debe estar entre 1 y 100.');
  const { page, limit } = result.data;
  return { page, limit, skip: (page - 1) * limit };
}

export function pageMeta(page: number, limit: number, total: number) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}
