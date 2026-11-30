import type { Request, RequestHandler } from 'express';
import { ResourceIdParamsSchema } from '@erp/contracts';
import { AppError } from '../errors/app-error.js';
import { ObraAsignacionModel } from '../../modules/projects/obra-asignacion.model.js';

const unrestricted = ['admin', 'direccion', 'consulta'];
export async function accessibleObraIds(req: Request) {
  if (req.user?.roles.some(role => unrestricted.includes(role))) return null;
  const assignments = await ObraAsignacionModel.find({ tenantId: req.tenantId, userId: req.user?.id }).select('obraId').lean();
  return assignments.map(item => item.obraId);
}

export function requireObraAccess(param: 'id' | 'obraId' = 'id'): RequestHandler {
  return async (req, _res, next) => {
    try {
      const parsed = ResourceIdParamsSchema.shape.id.safeParse(req.params[param]);
      if (!parsed.success) throw new AppError(422, 'Identificador de obra inválido.');
      const ids = await accessibleObraIds(req);
      if (ids && !ids.some(id => String(id) === parsed.data)) throw new AppError(403, 'No tienes acceso a esta obra.');
      next();
    } catch (error) { next(error); }
  };
}
