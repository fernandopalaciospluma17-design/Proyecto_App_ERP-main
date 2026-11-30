import { Router } from 'express';
import { CalcularApuInputSchema, CrearConceptoSchema, ResourceIdParamsSchema } from '@erp/contracts';
import { AppError } from '../../core/errors/app-error.js';
import { requireRoles } from '../../core/middlewares/auth.middleware.js';
import { readPage, pageMeta } from '../../core/utils/pagination.js';
import { UnidadModel } from '../unidades/unidad.model.js';
import { ConceptoModel } from './concepto.model.js';
import { ApuModel } from './apu.model.js';
import { activarVersion, calcular, crearVersion } from './apu.service.js';

const router: Router = Router();
router.post('/calcular', requireRoles('admin', 'costos'), async (req, res, next) => {
  try {
    if (!req.tenantId) throw new AppError(400, 'Empresa requerida.');
    const parsed = CalcularApuInputSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(422, 'Revisa las líneas y los parámetros del análisis.');
    res.json({ success: true, data: await calcular(req.tenantId, parsed.data) });
  } catch (error) { next(error); }
});

router.get('/conceptos', requireRoles('admin', 'costos', 'residente', 'direccion', 'consulta'), async (req, res, next) => {
  try {
    const { page, limit, skip } = readPage(req.query);
    const filter = { tenantId: req.tenantId, isActive: true };
    const [items, total] = await Promise.all([
      ConceptoModel.find(filter).sort({ clave: 1, _id: 1 }).skip(skip).limit(limit).lean(),
      ConceptoModel.countDocuments(filter)
    ]);
    res.json({ success: true, data: items.map(item => ({ ...item, id: String(item._id) })), meta: pageMeta(page, limit, total) });
  } catch (error) { next(error); }
});

router.post('/conceptos', requireRoles('admin', 'costos'), async (req, res, next) => {
  try {
    const parsed = CrearConceptoSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(422, 'Revisa los datos del concepto.');
    if (!await UnidadModel.exists({ _id: parsed.data.unidadId, tenantId: req.tenantId, isActive: true })) throw new AppError(404, 'Unidad no encontrada.');
    const item = await ConceptoModel.create({ ...parsed.data, tenantId: req.tenantId });
    res.status(201).json({ success: true, data: { ...item.toObject(), id: item.id } });
  } catch (error) {
    if (typeof error === 'object' && error && 'code' in error && error.code === 11000) return next(new AppError(409, 'La clave del concepto ya existe.'));
    next(error);
  }
});

router.get('/conceptos/:id/versiones', requireRoles('admin', 'costos', 'residente', 'direccion', 'consulta'), async (req, res, next) => {
  try {
    const id = ResourceIdParamsSchema.shape.id.safeParse(req.params.id);
    if (!id.success) throw new AppError(422, 'Identificador de concepto inválido.');
    if (!await ConceptoModel.exists({ _id: id.data, tenantId: req.tenantId, isActive: true })) throw new AppError(404, 'Concepto no encontrado.');
    const { page, limit, skip } = readPage(req.query);
    const filter = { tenantId: req.tenantId, conceptoId: id.data };
    const [items, total] = await Promise.all([ApuModel.find(filter).sort({ version: -1 }).skip(skip).limit(limit).lean(), ApuModel.countDocuments(filter)]);
    res.json({ success: true, data: items.map(item => ({ ...item, id: String(item._id) })), meta: pageMeta(page, limit, total) });
  } catch (error) { next(error); }
});

router.post('/conceptos/:id/versiones', requireRoles('admin', 'costos'), async (req, res, next) => {
  try {
    if (!req.tenantId) throw new AppError(400, 'Empresa requerida.');
    const id = ResourceIdParamsSchema.shape.id.safeParse(req.params.id);
    const parsed = CalcularApuInputSchema.safeParse(req.body);
    if (!id.success || !parsed.success) throw new AppError(422, 'Revisa el concepto y los datos del análisis.');
    const item = await crearVersion(req.tenantId, id.data, parsed.data);
    res.status(201).json({ success: true, data: { ...item.toObject(), id: item.id } });
  } catch (error) { next(error); }
});

router.post('/conceptos/:id/versiones/:apuId/activar', requireRoles('admin', 'costos'), async (req, res, next) => {
  try {
    if (!req.tenantId) throw new AppError(400, 'Empresa requerida.');
    const id = ResourceIdParamsSchema.shape.id.safeParse(req.params.id);
    const apuId = ResourceIdParamsSchema.shape.id.safeParse(req.params.apuId);
    if (!id.success || !apuId.success) throw new AppError(422, 'Identificador inválido.');
    const item = await activarVersion(req.tenantId, id.data, apuId.data);
    res.json({ success: true, data: { ...item, id: String(item._id) } });
  } catch (error) { next(error); }
});
export default router;
