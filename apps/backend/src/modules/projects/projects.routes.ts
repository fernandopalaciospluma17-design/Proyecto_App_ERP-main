import { readPage, pageMeta } from '../../core/utils/pagination.js';
import { Router } from 'express';
import { CreateProjectInputSchema, UpdateProjectInputSchema, ResourceIdParamsSchema } from '@erp/contracts';
import { AppError } from '../../core/errors/app-error.js';
import { requireRoles } from '../../core/middlewares/auth.middleware.js';
import { ProjectModel } from './project.model.js';

const router: Router = Router();

router.get('/', requireRoles('admin', 'projects', 'sales'), async (req, res, next) => {
  try {
    const { page, limit, skip } = readPage(req.query);
    const filter = { tenantId: req.tenantId };
    const [items, total] = await Promise.all([
      ProjectModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      ProjectModel.countDocuments(filter)
    ]);
    res.json({ success: true, meta: pageMeta(page, limit, total), data: items.map((item) => ({ ...item, id: String(item._id) })) });
  } catch (error) { next(error); }
});

router.post('/', requireRoles('admin', 'projects'), async (req, res, next) => {
  try {
    const parsed = CreateProjectInputSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(422, 'Revisa los datos del proyecto.');
    const item = await ProjectModel.create({ ...parsed.data, tenantId: req.tenantId });
    res.status(201).json({ success: true, data: { ...item.toObject(), id: item.id } });
  } catch (error) { next(error); }
});

router.patch('/:id', requireRoles('admin', 'projects'), async (req, res, next) => {
  try {
    const id = ResourceIdParamsSchema.shape.id.safeParse(req.params.id);
    const parsed = UpdateProjectInputSchema.safeParse(req.body);
    if (!id.success || !parsed.success) throw new AppError(422, 'Actualización de proyecto inválida.');
    const item = await ProjectModel.findOneAndUpdate({ _id: id.data, tenantId: req.tenantId }, { $set: parsed.data }, { new: true, runValidators: true }).lean();
    if (!item) throw new AppError(404, 'Proyecto no encontrado.');
    res.json({ success: true, data: { ...item, id: String(item._id) } });
  } catch (error) { next(error); }
});

export default router;
