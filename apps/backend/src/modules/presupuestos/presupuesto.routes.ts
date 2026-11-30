import { Router } from 'express';
import { CrearPresupuestoSchema, ResourceIdParamsSchema } from '@erp/contracts';
import { AppError } from '../../core/errors/app-error.js';
import { requireRoles } from '../../core/middlewares/auth.middleware.js';
import { requireObraAccess } from '../../core/security/obra-access.js';
import { pageMeta, readPage } from '../../core/utils/pagination.js';
import { ProjectModel } from '../projects/project.model.js';
import { PresupuestoModel } from './presupuesto.model.js';
import { aprobarPresupuesto, crearPresupuesto } from './presupuesto.service.js';

const router: Router = Router({ mergeParams: true });
router.get('/', requireRoles('admin', 'direccion', 'costos', 'residente', 'compras', 'contabilidad', 'consulta'), requireObraAccess(), async (req, res, next) => {
  try {
    if (!await ProjectModel.exists({ _id: req.params.id, tenantId: req.tenantId })) throw new AppError(404, 'Obra no encontrada.');
    const { page, limit, skip } = readPage(req.query);
    const filter = { tenantId: req.tenantId, obraId: req.params.id };
    const [items, total] = await Promise.all([PresupuestoModel.find(filter).sort({ version: -1 }).skip(skip).limit(limit).lean(), PresupuestoModel.countDocuments(filter)]);
    res.json({ success: true, data: items.map(item => ({ ...item, id: String(item._id) })), meta: pageMeta(page, limit, total) });
  } catch (error) { next(error); }
});
router.post('/', requireRoles('admin', 'costos'), requireObraAccess(), async (req, res, next) => {
  try {
    if (!req.tenantId) throw new AppError(400, 'Empresa requerida.');
    const parsed = CrearPresupuestoSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(422, 'Revisa las partidas y el IVA.');
    const item = await crearPresupuesto(req.tenantId, String(req.params.id), parsed.data);
    res.status(201).json({ success: true, data: { ...item.toObject(), id: item.id } });
  } catch (error) { next(error); }
});
router.post('/:presupuestoId/aprobar', requireRoles('admin', 'costos'), requireObraAccess(), async (req, res, next) => {
  try {
    if (!req.tenantId || !req.user) throw new AppError(401, 'No autenticado.');
    const id = ResourceIdParamsSchema.shape.id.safeParse(req.params.presupuestoId);
    if (!id.success) throw new AppError(422, 'Identificador de presupuesto inválido.');
    const item = await aprobarPresupuesto(req.tenantId, String(req.params.id), id.data, req.user.id);
    res.json({ success: true, data: { ...item, id: String(item._id) } });
  } catch (error) { next(error); }
});
export default router;
