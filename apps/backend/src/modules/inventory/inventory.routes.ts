import { Router } from 'express';
import {
  ProductListQuerySchema,
  CreateProductInputSchema,
  ResourceIdParamsSchema,
  StockAdjustmentInputSchema,
  UpdateProductInputSchema,
  ConfigurarInsumoSchema
} from '@erp/contracts';
import { AppError } from '../../core/errors/app-error.js';
import { requireRoles } from '../../core/middlewares/auth.middleware.js';
import { validateRequest } from '../../core/middlewares/validation.middleware.js';
import { adjustStock, createProduct, deleteProduct, listProducts, updateProduct } from './inventory.service.js';
import { ProductModel } from './product.model.js';
import { UnidadModel } from '../unidades/unidad.model.js';

const router: Router = Router();

router.patch('/products/:id/insumo', requireRoles('admin', 'costos'), async (req, res, next) => {
  try {
    const id = ResourceIdParamsSchema.shape.id.safeParse(req.params.id);
    const parsed = ConfigurarInsumoSchema.safeParse(req.body);
    if (!id.success || !parsed.success) throw new AppError(422, 'Revisa los datos del insumo.');
    if (!await UnidadModel.exists({ _id: parsed.data.unidadId, tenantId: req.tenantId, isActive: true })) throw new AppError(404, 'Unidad no encontrada.');
    const item = await ProductModel.findOneAndUpdate({ _id: id.data, tenantId: req.tenantId, isActive: { $ne: false } }, { $set: parsed.data }, { new: true, runValidators: true }).select('sku name unidadId tipo costoReferencia').lean();
    if (!item) throw new AppError(404, 'Insumo no encontrado.');
    res.json({ success: true, data: { ...item, id: String(item._id) } });
  } catch (error) { next(error); }
});

router.get(
  '/products',
  requireRoles('admin', 'costos', 'sales', 'inventory', 'accounting', 'purchasing'),
  validateRequest({ query: ProductListQuerySchema }),
  async (req, res, next) => {
    try {
      if (!req.tenantId) throw new AppError(400, 'Tenant requerido');
      const result = await listProducts(req.tenantId, req.query as never);
      res.json({ success: true, data: result.items, meta: result.meta });
    } catch (error) { next(error); }
  }
);

router.post(
  '/products',
  requireRoles('admin', 'inventory', 'purchasing'),
  validateRequest({ body: CreateProductInputSchema }),
  async (req, res, next) => {
    try {
      if (!req.tenantId) throw new AppError(400, 'Tenant requerido');
      const product = await createProduct(req.tenantId, req.body);
      res.status(201).json({ success: true, data: product });
    } catch (error) { next(error); }
  }
);

router.patch(
  '/products/:id',
  requireRoles('admin', 'inventory', 'purchasing'),
  validateRequest({ params: ResourceIdParamsSchema, body: UpdateProductInputSchema }),
  async (req, res, next) => {
    try {
      if (!req.tenantId) throw new AppError(400, 'Tenant requerido');
      const product = await updateProduct(req.tenantId, String(req.params.id), req.body);
      res.json({ success: true, data: product });
    } catch (error) { next(error); }
  }
);

router.delete(
  '/products/:id',
  requireRoles('admin', 'inventory', 'purchasing'),
  validateRequest({ params: ResourceIdParamsSchema }),
  async (req, res, next) => {
    try {
      if (!req.tenantId) throw new AppError(400, 'Tenant requerido');
      const product = await deleteProduct(req.tenantId, String(req.params.id));
      res.json({ success: true, data: product });
    } catch (error) { next(error); }
  }
);

router.post(
  '/products/:id/adjust-stock',
  requireRoles('admin', 'inventory', 'purchasing'),
  validateRequest({ params: ResourceIdParamsSchema, body: StockAdjustmentInputSchema }),
  async (req, res, next) => {
    try {
      if (!req.tenantId) throw new AppError(400, 'Tenant requerido');
      const product = await adjustStock(req.tenantId, String(req.params.id), req.body);
      res.json({ success: true, data: product });
    } catch (error) { next(error); }
  }
);

export default router;
