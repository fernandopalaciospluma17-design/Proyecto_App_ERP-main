import { readPage, pageMeta } from '../../core/utils/pagination.js';
import { Router } from 'express';
import { CreateProjectInputSchema, UpdateProjectInputSchema, ResourceIdParamsSchema, CreateObraAsignacionSchema } from '@erp/contracts';
import { AppError } from '../../core/errors/app-error.js';
import { requireRoles } from '../../core/middlewares/auth.middleware.js';
import { ProjectModel } from './project.model.js';
import { ObraAsignacionModel } from './obra-asignacion.model.js';
import { UserModel } from '../auth/user.model.js';
import { accessibleObraIds, requireObraAccess } from '../../core/security/obra-access.js';
import { obraPermissions } from '../../core/security/permissions.js';
import bitacoraRoutes from '../bitacora/bitacora.routes.js';
import presupuestoRoutes from '../presupuestos/presupuesto.routes.js';

const router: Router = Router();
router.use('/:id/bitacora', bitacoraRoutes);
router.use('/:id/presupuestos', presupuestoRoutes);

router.get('/', requireRoles(...obraPermissions.read), async (req, res, next) => {
  try {
    const { page, limit, skip } = readPage(req.query);
    const ids = await accessibleObraIds(req);
    const filter = { tenantId: req.tenantId, ...(ids === null ? {} : { _id: { $in: ids } }) };
    const [items, total] = await Promise.all([
      ProjectModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      ProjectModel.countDocuments(filter)
    ]);
    res.json({ success: true, meta: pageMeta(page, limit, total), data: items.map((item) => ({ ...item, id: String(item._id) })) });
  } catch (error) { next(error); }
});

router.post('/', requireRoles(...obraPermissions.create), async (req, res, next) => {
  try {
    const parsed = CreateProjectInputSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(422, 'Revisa los datos del proyecto.');
    const item = await ProjectModel.create({ ...parsed.data, tenantId: req.tenantId });
    res.status(201).json({ success: true, data: { ...item.toObject(), id: item.id } });
  } catch (error) { next(error); }
});

router.patch('/:id', requireRoles(...obraPermissions.update), requireObraAccess(), async (req, res, next) => {
  try {
    const id = ResourceIdParamsSchema.shape.id.safeParse(req.params.id);
    const parsed = UpdateProjectInputSchema.safeParse(req.body);
    if (!id.success || !parsed.success) throw new AppError(422, 'Actualización de proyecto inválida.');
    const item = await ProjectModel.findOneAndUpdate({ _id: id.data, tenantId: req.tenantId }, { $set: parsed.data }, { new: true, runValidators: true }).lean();
    if (!item) throw new AppError(404, 'Proyecto no encontrado.');
    res.json({ success: true, data: { ...item, id: String(item._id) } });
  } catch (error) { next(error); }
});

router.get('/:id/team', requireRoles(...obraPermissions.manageTeam), requireObraAccess(), async (req, res, next) => {
  try {
    const { page, limit, skip } = readPage(req.query);
    if (!await ProjectModel.exists({ _id: req.params.id, tenantId: req.tenantId })) throw new AppError(404, 'Obra no encontrada.');
    const filter = { tenantId: req.tenantId, obraId: req.params.id };
    const [items, total] = await Promise.all([
      ObraAsignacionModel.find(filter).sort({ _id: 1 }).skip(skip).limit(limit).lean(),
      ObraAsignacionModel.countDocuments(filter)
    ]);
    res.json({ success: true, data: items.map(item => ({ ...item, id: String(item._id) })), meta: pageMeta(page, limit, total) });
  } catch (error) { next(error); }
});

router.post('/:id/team', requireRoles(...obraPermissions.manageTeam), requireObraAccess(), async (req, res, next) => {
  try {
    const parsed = CreateObraAsignacionSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(422, 'Revisa los datos de la asignación.');
    const [obra, user] = await Promise.all([
      ProjectModel.exists({ _id: req.params.id, tenantId: req.tenantId }),
      UserModel.exists({ _id: parsed.data.userId, tenantId: req.tenantId, isActive: true })
    ]);
    if (!obra || !user) throw new AppError(404, 'Obra o usuario no encontrado.');
    const filter = { tenantId: req.tenantId, obraId: req.params.id, userId: parsed.data.userId };
    const item = await ObraAsignacionModel.findOneAndUpdate(filter, { $set: { rolEnObra: parsed.data.rolEnObra } }, { upsert: true, new: true, runValidators: true }).lean();
    res.status(201).json({ success: true, data: { ...item, id: String(item!._id) } });
  } catch (error) { next(error); }
});

export default router;
