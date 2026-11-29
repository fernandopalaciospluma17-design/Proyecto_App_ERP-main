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
    filter.$or = [
      { number: { $regex: options.search, $options: 'i' } },
      { 'customer.name': { $regex: options.search, $options: 'i' } }
    ];
  }

  const sortField = options.sortBy || 'issuedAt';
  const sortDirection = options.sortOrder === 'asc' ? 1 : -1;

  const [invoices, total] = await Promise.all([
    InvoiceModel.find(filter)
      .sort({ [sortField]: sortDirection })
      .skip(skip)
      .limit(limit)
      .lean(),
    InvoiceModel.countDocuments(filter)
  ]);

  return {
    items: invoices.map((invoice) => ({ ...invoice, id: String(invoice._id), status: invoice.status ?? 'pending' })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
  };
}

export async function getInvoiceById(tenantId: string, id: string) {
  const invoice = await InvoiceModel.findOne({ _id: id, tenantId }).lean();
  if (!invoice) throw new NotFoundError(`Factura con id '${id}' no encontrada`);
  return { ...invoice, id: String(invoice._id), status: invoice.status ?? 'pending' };
}

export async function updateInvoiceStatus(tenantId: string, id: string, status: 'paid' | 'cancelled') {
  const invoice = await InvoiceModel.findOne({ _id: id, tenantId });
  if (!invoice) throw new NotFoundError(`Factura con id '${id}' no encontrada`);
  const currentStatus = invoice.status ?? 'pending';

  if (currentStatus === 'cancelled') {
    throw new ValidationError('La factura ya está cancelada.');
  }
  if (status === 'paid') {
    if (currentStatus === 'paid') return { ...invoice.toObject(), id: invoice.id };
    invoice.status = 'paid';
    invoice.paidAt = new Date();
    await invoice.save();
    await CashMovementModel.updateOne(
      { tenantId, sourceType: 'invoice', sourceId: invoice.id },
      { $setOnInsert: { tenantId, type: 'income', category: 'Ventas', concept: `Cobro factura ${invoice.number}`, amount: invoice.total, occurredAt: invoice.paidAt, createdBy: 'system', sourceType: 'invoice', sourceId: invoice.id } },
      { upsert: true }
    );
    return { ...invoice.toObject(), id: invoice.id };
  }

  return withTransaction(async (session: mongoose.ClientSession) => {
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
        occurredAt: new Date()
      })),
      { session }
    );

    await JournalEntryModel.create([{
      tenantId,
      fecha: new Date(),
      glosa: `Cancelación factura ${invoice.number}`,
      lines: [
        { accountId: 'accounts-receivable', debit: 0, credit: invoice.total },
        { accountId: 'sales', debit: invoice.subtotal, credit: 0 },
        { accountId: 'taxes-payable', debit: invoice.impuestos, credit: 0 }
      ]
    }], { session });

    const updated = await InvoiceModel.findOneAndUpdate(
      { _id: id, tenantId, status: { $ne: 'cancelled' } },
      { $set: { status: 'cancelled', paidAt: null } },
      { new: true, session }
    );
    if (!updated) throw new ValidationError('La factura ya fue cancelada.');
    return { ...updated.toObject(), id: updated.id };
  });
}
