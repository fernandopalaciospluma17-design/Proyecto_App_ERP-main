import { Router } from 'express';
import { BitacoraQuerySchema, CrearBitacoraSchema } from '@erp/contracts';
import { AppError } from '../../core/errors/app-error.js';
import { requireRoles } from '../../core/middlewares/auth.middleware.js';
import { requireObraAccess } from '../../core/security/obra-access.js';
import { obraPermissions } from '../../core/security/permissions.js';
import { pageMeta } from '../../core/utils/pagination.js';
import { ProjectModel } from '../projects/project.model.js';
import { BitacoraModel } from './bitacora.model.js';

const router: Router = Router({ mergeParams: true });
router.get('/', requireRoles(...obraPermissions.read), requireObraAccess(), async (req, res, next) => {
  try {
    const query = BitacoraQuerySchema.safeParse(req.query);
    if (!query.success) throw new AppError(422, 'Revisa los filtros de la bitácora.');
    if (!await ProjectModel.exists({ tenantId: req.tenantId, _id: req.params.id })) throw new AppError(404, 'Obra no encontrada.');
    const { page, limit, tipo, desde, hasta } = query.data;
    const filter = { tenantId: req.tenantId, obraId: req.params.id, ...(tipo ? { tipo } : {}), ...(desde || hasta ? { fechaHecho: { ...(desde ? { $gte: desde } : {}), ...(hasta ? { $lte: hasta } : {}) } } : {}) };
    const [items, total] = await Promise.all([
      BitacoraModel.find(filter).sort({ fechaHecho: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      BitacoraModel.countDocuments(filter)
    ]);
    res.json({ success: true, data: items.map(item => ({ ...item, id: String(item._id) })), meta: pageMeta(page, limit, total) });
  } catch (error) { next(error); }
});
router.post('/', requireRoles('admin', 'residente', 'projects'), requireObraAccess(), async (req, res, next) => {
  try {
    const parsed = CrearBitacoraSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(422, 'Revisa los datos de la entrada.');
    if (!req.user) throw new AppError(401, 'No autenticado.');
    if (!await ProjectModel.exists({ tenantId: req.tenantId, _id: req.params.id })) throw new AppError(404, 'Obra no encontrada.');
    const item = await BitacoraModel.create({ ...parsed.data, tenantId: req.tenantId, obraId: req.params.id, autorId: req.user.id });
    res.status(201).json({ success: true, data: { ...item.toObject(), id: item.id } });
  } catch (error) { next(error); }
});
export default router;
