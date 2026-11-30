import { Router } from 'express';
import { CreateUnidadSchema } from '@erp/contracts';
import { AppError } from '../../core/errors/app-error.js';
import { requireRoles } from '../../core/middlewares/auth.middleware.js';
import { pageMeta, readPage } from '../../core/utils/pagination.js';
import { UnidadModel } from './unidad.model.js';

const router: Router = Router();
router.get('/', requireRoles('admin', 'costos'), async (req, res, next) => {
  try {
    const { page, limit, skip } = readPage(req.query);
    const filter = { tenantId: req.tenantId, isActive: true };
    const [items, total] = await Promise.all([
      UnidadModel.find(filter).sort({ clave: 1, _id: 1 }).skip(skip).limit(limit).lean(),
      UnidadModel.countDocuments(filter)
    ]);
    res.json({ success: true, data: items.map(item => ({ ...item, id: String(item._id) })), meta: pageMeta(page, limit, total) });
  } catch (error) { next(error); }
});
router.post('/', requireRoles('admin', 'costos'), async (req, res, next) => {
  try {
    const parsed = CreateUnidadSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(422, 'Revisa los datos de la unidad.');
    const item = await UnidadModel.create({ ...parsed.data, tenantId: req.tenantId });
    res.status(201).json({ success: true, data: { ...item.toObject(), id: item.id } });
  } catch (error) {
    if (typeof error === 'object' && error && 'code' in error && error.code === 11000) return next(new AppError(409, 'La clave de unidad ya existe.'));
    next(error);
  }
});
export default router;
