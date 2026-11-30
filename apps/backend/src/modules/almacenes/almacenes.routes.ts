import { Router } from 'express';
import { CrearAlmacenSchema } from '@erp/contracts';
import { AppError } from '../../core/errors/app-error.js';
import { requireRoles } from '../../core/middlewares/auth.middleware.js';
import { accessibleObraIds } from '../../core/security/obra-access.js';
import { pageMeta, readPage } from '../../core/utils/pagination.js';
import { ProjectModel } from '../projects/project.model.js';
import { AlmacenModel } from './almacen.model.js';

const router: Router = Router();
router.get('/', requireRoles('admin', 'direccion', 'costos', 'residente', 'almacen', 'compras', 'contabilidad', 'consulta'), async (req, res, next) => {
  try {
    const { page, limit, skip } = readPage(req.query);
    const ids = await accessibleObraIds(req);
    const filter = { tenantId: req.tenantId, isActive: true, ...(ids === null ? {} : { obraId: { $in: ids } }) };
    const [items, total] = await Promise.all([
      AlmacenModel.find(filter).sort({ nombre: 1, _id: 1 }).skip(skip).limit(limit).lean(),
      AlmacenModel.countDocuments(filter)
    ]);
    res.json({ success: true, data: items.map(item => ({ ...item, id: String(item._id) })), meta: pageMeta(page, limit, total) });
  } catch (error) { next(error); }
});

router.post('/', requireRoles('admin'), async (req, res, next) => {
  try {
    const parsed = CrearAlmacenSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(422, 'Revisa los datos del almacén.');
    if (parsed.data.tipo === 'obra' && !await ProjectModel.exists({ tenantId: req.tenantId, _id: parsed.data.obraId })) throw new AppError(404, 'Obra no encontrada.');
    const item = await AlmacenModel.create({ ...parsed.data, tenantId: req.tenantId });
    res.status(201).json({ success: true, data: { ...item.toObject(), id: item.id } });
  } catch (error) { next(error); }
});
export default router;
