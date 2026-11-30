import { readPage, pageMeta } from '../../core/utils/pagination.js';
import { nextFolio } from '../../core/folios/next-folio.js';
import { Router } from 'express';
import { CreatePurchaseInputSchema, UpdatePurchaseStatusSchema, ResourceIdParamsSchema } from '@erp/contracts';
import { AppError } from '../../core/errors/app-error.js';
import { requireRoles } from '../../core/middlewares/auth.middleware.js';
import { withTransaction } from '../../core/database/transaction.helper.js';
import { ContactModel } from '../contacts/contact.model.js';
import { ProductModel } from '../inventory/product.model.js';
import { StockBalanceModel } from '../inventory/stock-balance.model.js';
import { StockMovementModel } from '../inventory/stock-movement.model.js';
import { PurchaseModel } from './purchase.model.js';

const router: Router = Router();

router.get('/', requireRoles('admin', 'accounting', 'purchasing'), async (req, res, next) => {
  try {
    const { page, limit, skip } = readPage(req.query);
    const filter = { tenantId: req.tenantId };
    const [items, stats] = await Promise.all([
      PurchaseModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      PurchaseModel.aggregate<{ total: number; committed: number }>([
        { $match: filter },
        { $group: { _id: null, total: { $sum: 1 }, committed: { $sum: { $cond: [{ $ne: ['$status', 'cancelled'] }, '$total', 0] } } } }
      ])
    ]);
    res.json({ success: true, meta: pageMeta(page, limit, stats[0]?.total ?? 0), summary: { committed: stats[0]?.committed ?? 0 }, data: items.map((item) => ({ ...item, id: String(item._id) })) });
  } catch (error) { next(error); }
});

router.post('/', requireRoles('admin', 'accounting', 'purchasing'), async (req, res, next) => {
  try {
    const parsed = CreatePurchaseInputSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(422, 'Revisa el proveedor y los productos de la compra.');
    const tenantId = String(req.tenantId);
    const input = parsed.data;
    const purchase = await withTransaction(async session => {
      const supplier = await ContactModel.findOne({ _id: input.supplierId, tenantId, type: 'Proveedor', isActive: { $ne: false } }).session(session).lean();
      if (!supplier) throw new AppError(422, 'Selecciona un proveedor válido.');
      const ids = [...new Set(input.items.map((item) => item.productId))];
      const products = await ProductModel.find({ _id: { $in: ids }, tenantId, isActive: { $ne: false } }).session(session).lean();
      const byId = new Map(products.map((item) => [String(item._id), item]));
      if (products.length !== ids.length) throw new AppError(422, 'Uno de los productos no existe.');
      const items = input.items.map((item) => {
        const product = byId.get(item.productId)!;
        return { ...item, sku: product.sku, description: product.name };
      });
      const total = items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
      const number = await nextFolio(tenantId, 'OC', session);
      const order = new PurchaseModel({
        tenantId, number, supplier: { id: String(supplier._id), name: supplier.name },
        items, total, expectedAt: input.expectedAt
      });
      return order.save({ session });
    });
    res.status(201).json({ success: true, data: { ...purchase.toObject(), id: purchase.id } });
  } catch (error) { next(error); }
});

router.patch('/:id/status', requireRoles('admin', 'accounting', 'purchasing'), async (req, res, next) => {
  try {
    const parsedId = ResourceIdParamsSchema.shape.id.safeParse(req.params.id);
    const parsed = UpdatePurchaseStatusSchema.safeParse(req.body);
    if (!parsedId.success || !parsed.success) throw new AppError(422, 'Cambio de estado inválido.');
    const tenantId = String(req.tenantId);
    const updated = await withTransaction(async (session) => {
      const purchase = await PurchaseModel.findOne({ _id: parsedId.data, tenantId }).session(session);
      if (!purchase) throw new AppError(404, 'Orden de compra no encontrada.');
      if (purchase.status === 'received' || purchase.status === 'cancelled') throw new AppError(409, 'Esta orden ya está cerrada.');
      if (parsed.data.status === 'received') {
        for (const item of purchase.items) {
          await StockBalanceModel.updateOne({ tenantId, productId: item.productId }, { $inc: { currentStock: item.quantity } }, { upsert: true, session });
          await StockMovementModel.create([{ tenantId, productId: item.productId, type: 'ENTRADA', quantity: item.quantity, referenceId: purchase.number, occurredAt: new Date() }], { session });
        }
        purchase.receivedAt = new Date();
      }
      purchase.status = parsed.data.status;
      await purchase.save({ session });
      return purchase;
    });
    res.json({ success: true, data: { ...updated.toObject(), id: updated.id } });
  } catch (error) { next(error); }
});

export default router;
