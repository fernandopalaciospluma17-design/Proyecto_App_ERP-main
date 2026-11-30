import { Router } from 'express';
import { calcularApu, CalcularApuInputSchema, type ApuLinea } from '@erp/contracts';
import { AppError } from '../../core/errors/app-error.js';
import { requireRoles } from '../../core/middlewares/auth.middleware.js';
import { ProductModel } from '../inventory/product.model.js';

const router: Router = Router();
router.post('/calcular', requireRoles('admin', 'costos'), async (req, res, next) => {
  try {
    const parsed = CalcularApuInputSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(422, 'Revisa las líneas y los parámetros del análisis.');
    const products = await ProductModel.find({ tenantId: req.tenantId, isActive: { $ne: false }, _id: { $in: parsed.data.lineas.map(linea => linea.insumoId) } }).lean();
    const byId = new Map(products.map(product => [String(product._id), product]));
    const lineas: ApuLinea[] = parsed.data.lineas.map(linea => {
      const product = byId.get(linea.insumoId.toLowerCase());
      if (!product || !product.unidadId || !product.tipo || product.costoReferencia == null) throw new AppError(422, 'Hay insumos inexistentes o sin configurar.');
      return { tipo: product.tipo as ApuLinea['tipo'], consumo: linea.consumo, costoUnitario: product.costoReferencia };
    });
    res.json({ success: true, data: calcularApu(lineas, parsed.data.parametros) });
  } catch (error) { next(error); }
});
export default router;
