import { escapeRegex } from '../../core/utils/escape-regex.js';
import { CreateInvoiceInputSchema, InvoiceSchema, JournalEntrySchema, add, mul, pct, round2, round4, sum, type PaginationQuery } from '@erp/contracts';
import { withTransaction } from '../../core/database/transaction.helper.js';
import { ValidationError, NotFoundError } from '../../core/errors/app-error.js';
import { InvoiceModel } from './invoice.model.js';
import { StockMovementModel } from '../inventory/stock-movement.model.js';
import { StockBalanceModel } from '../inventory/stock-balance.model.js';
import { ProductModel } from '../inventory/product.model.js';
import { JournalEntryModel } from '../accounting/journal.model.js';
import { CashMovementModel } from '../finance/cash-movement.model.js';
import type mongoose from 'mongoose';

type InvoiceLine = { quantity: number; unitPrice: number; taxRate: number };

function priceInvoice<T extends InvoiceLine>(lines: T[]) {
  const amounts = lines.map(line => {
    const quantity = round4(line.quantity);
    if (quantity <= 0) throw new ValidationError('La cantidad debe ser al menos 0.0001 después del redondeo.');
    const unitPrice = round2(line.unitPrice);
    const base = mul(quantity, unitPrice);
    const net = round2(base);
    const tax = round2(pct(base, line.taxRate));
    const item = { ...line, quantity, unitPrice, lineTotal: round2(add(net, tax)) };
    return { item, net, tax };
  });
  const subtotal = round2(sum(amounts.map(line => line.net)));
  const impuestos = round2(sum(amounts.map(line => line.tax)));
  return {
    items: amounts.map(line => line.item),
    totals: { subtotal, impuestos, total: round2(add(subtotal, impuestos)) }
  };
}

export function calculateInvoiceTotals(items: InvoiceLine[]) {
  return priceInvoice(items).totals;
}

export async function createInvoice(input: unknown) {
  const parsed = CreateInvoiceInputSchema.extend({ tenantId: InvoiceSchema.shape.tenantId }).safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      'Datos de factura inválidos',
      parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }))
    );
  }

  const inputInvoice = parsed.data;
  const skuList = [...new Set(inputInvoice.items.map((item) => item.sku))];
  const products = await ProductModel.find({
    tenantId: inputInvoice.tenantId,
    isActive: { $ne: false },
    sku: { $in: skuList }
  }).lean();
  const productsBySku = new Map(products.map((product) => [product.sku, product]));

  const lines = inputInvoice.items.map((item) => {
    const product = productsBySku.get(item.sku);
    if (!product || String(product._id) !== item.productId) {
      throw new ValidationError('Producto inválido para la factura', [
        { field: `items.${inputInvoice.items.indexOf(item)}.productId`, message: `El producto '${item.sku}' no pertenece al tenant o no existe.` }
      ]);
    }

    return {
      productId: String(product._id),
      sku: product.sku,
      description: product.name,
      quantity: item.quantity,
      unitPrice: product.precio,
      taxRate: item.taxRate
    };
  });

  const { items, totals: { subtotal, impuestos, total } } = priceInvoice(lines);

  const invoice = {
    ...inputInvoice,
    items,
    subtotal,
    impuestos,
    total,
    status: 'pending' as const,
    paidAt: null
  };

  const journal = JournalEntrySchema.safeParse({
    tenantId: invoice.tenantId,
    fecha: invoice.issuedAt,
    glosa: `Factura ${invoice.number}`,
    lines: [
      { accountId: 'accounts-receivable', debit: total, credit: 0 },
      { accountId: 'sales', debit: 0, credit: subtotal },
      { accountId: 'taxes-payable', debit: 0, credit: impuestos }
    ]
  });

  if (!journal.success) {
    throw new ValidationError(
      'El asiento de la factura no cuadra',
      journal.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }))
    );
  }

  return withTransaction(async (session: mongoose.ClientSession) => {
    // Reserve/decrement materialized stock atomically before recording the movement.
    for (const item of items) {
      const result = await StockBalanceModel.updateOne(
        {
          tenantId: invoice.tenantId,
          productId: item.productId,
          currentStock: { $gte: item.quantity }
        },
        { $inc: { currentStock: -item.quantity } },
        { session }
      );
      if (result.modifiedCount !== 1) {
        throw new ValidationError('Stock insuficiente', [
          { field: `items.${items.indexOf(item)}.quantity`, message: `Stock insuficiente para '${item.sku}'.` }
        ]);
      }
    }

    const [saved] = await InvoiceModel.create([invoice], { session });
    if (!saved) throw new ValidationError('No fue posible guardar la factura.');

    await StockMovementModel.insertMany(
      items.map((item) => ({
        tenantId: invoice.tenantId,
        productId: item.productId,
        type: 'SALIDA',
        quantity: item.quantity,
        referenceId: invoice.number,
        occurredAt: invoice.issuedAt
      })),
      { session }
    );

    await JournalEntryModel.create([journal.data], { session });

    return { ...saved.toObject(), id: saved.id };
  });
}

export async function listInvoices(tenantId: string, options: PaginationQuery) {
  const page = options.page || 1;
  const limit = options.limit || 20;
  const skip = (page - 1) * limit;
  const filter: Record<string, unknown> = { tenantId };

  if (options.search) {
    const pattern = escapeRegex(options.search);
    filter.$or = [
      { number: { $regex: pattern, $options: 'i' } },
      { 'customer.name': { $regex: pattern, $options: 'i' } }
    ];
  }

  const sortField = options.sortBy || 'issuedAt';
  const sortDirection = options.sortOrder === 'asc' ? 1 : -1;

  const [invoices, stats] = await Promise.all([
    InvoiceModel.find(filter)
      .sort({ [sortField]: sortDirection, _id: sortDirection })
      .skip(skip)
      .limit(limit)
      .lean(),
    InvoiceModel.aggregate<{ total: number; sales: number; receivables: number }>([
      { $match: filter },
      { $group: {
        _id: null, total: { $sum: 1 },
        sales: { $sum: { $cond: [{ $ne: ['$status', 'cancelled'] }, '$total', 0] } },
        receivables: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$status', 'pending'] }, 'pending'] }, '$total', 0] } }
      } }
    ])
  ]);

  const { total, sales, receivables } = stats[0] ?? { total: 0, sales: 0, receivables: 0 };
  return {
    summary: { sales, receivables },
    items: invoices.map((invoice) => ({ ...invoice, id: String(invoice._id), status: invoice.status ?? 'pending' })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
  };
}

export async function getInvoiceById(tenantId: string, id: string) {
  const invoice = await InvoiceModel.findOne({ _id: id, tenantId }).lean();
  if (!invoice) throw new NotFoundError(`Factura con id '${id}' no encontrada`);
  return { ...invoice, id: String(invoice._id), status: invoice.status ?? 'pending' };
}

export async function updateInvoiceStatus(tenantId: string, id: string, status: 'paid' | 'cancelled', actorId = 'system') {
  return withTransaction(async (session: mongoose.ClientSession) => {
    const invoice = await InvoiceModel.findOne({ _id: id, tenantId }).session(session);
    if (!invoice) throw new NotFoundError(`Factura con id '${id}' no encontrada`);
    if (invoice.status === 'cancelled') throw new ValidationError('La factura ya está cancelada.');

    const wasPaid = invoice.status === 'paid';
    const paidAt = invoice.paidAt;
    const now = new Date();
    if (invoice.status !== status) {
      invoice.status = status;
      invoice.paidAt = status === 'paid' ? now : null;
      await invoice.save({ session });
    }

    if ((wasPaid || status === 'paid') && invoice.total > 0) {
      const source = { tenantId, sourceId: invoice.id, sourceType: 'invoice' };
      const original = await CashMovementModel.findOne(source).session(session).lean();
      if (original && (original.type !== 'income' || original.amount !== invoice.total)) {
        throw new ValidationError('El ingreso registrado no coincide con la factura. Revisa el movimiento de caja.');
      }
      if (!original) {
        // Una factura heredada puede estar pagada sin ingreso por un fallo del flujo anterior.
        if (wasPaid && status === 'paid') {
          // Serializa dos reintentos que intenten recuperar el mismo cobro histórico.
          await InvoiceModel.updateOne({ _id: invoice._id, tenantId }, { $inc: { __v: 1 } }, { session });
        }
        const occurredAt = wasPaid ? paidAt : now;
        if (!occurredAt) throw new ValidationError('Falta la fecha del cobro histórico. Revisa la factura antes de continuar.');
        await CashMovementModel.create([{
          ...source, type: 'income', category: 'Ventas', concept: `Cobro factura ${invoice.number}`,
          amount: invoice.total, occurredAt, createdBy: wasPaid ? 'system' : actorId
        }], { session });
      }
      if (status === 'cancelled') {
        await CashMovementModel.create([{
          ...source, sourceType: 'invoice-cancel', type: 'expense', category: 'Ventas',
          concept: `Cancelación del cobro de factura ${invoice.number}`,
          amount: invoice.total, occurredAt: now, createdBy: actorId
        }], { session });
      }
    }

    if (status === 'paid') return { ...invoice.toObject(), id: invoice.id };

    for (const item of invoice.items) {
      await StockBalanceModel.updateOne(
        { tenantId, productId: item.productId },
        { $inc: { currentStock: item.quantity } },
        { session, upsert: true }
      );
    }

    await StockMovementModel.insertMany(
      invoice.items.map((item) => ({
        tenantId,
        productId: item.productId,
        type: 'ENTRADA',
        quantity: item.quantity,
        referenceId: `CANCELACION:${invoice.number}`,
        occurredAt: now
      })),
      { session }
    );

    await JournalEntryModel.create([{
      tenantId,
      fecha: now,
      glosa: `Cancelación factura ${invoice.number}`,
      lines: [
        { accountId: 'accounts-receivable', debit: 0, credit: invoice.total },
        { accountId: 'sales', debit: invoice.subtotal, credit: 0 },
        { accountId: 'taxes-payable', debit: invoice.impuestos, credit: 0 }
      ]
    }], { session });
    return { ...invoice.toObject(), id: invoice.id };
  });
}
