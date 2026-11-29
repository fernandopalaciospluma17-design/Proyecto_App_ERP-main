import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createProduct } from '../../src/modules/inventory/inventory.service.js';
import { StockBalanceModel } from '../../src/modules/inventory/stock-balance.model.js';
import { ProductModel } from '../../src/modules/inventory/product.model.js';
import { StockMovementModel } from '../../src/modules/inventory/stock-movement.model.js';
import { InvoiceModel } from '../../src/modules/sales/invoice.model.js';
import { JournalEntryModel } from '../../src/modules/accounting/journal.model.js';
import { createInvoice } from '../../src/modules/sales/sales.service.js';

let replica: MongoMemoryReplSet;
beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replica.getUri());
  await Promise.all([ProductModel.init(), StockBalanceModel.init(), StockMovementModel.init(), InvoiceModel.init(), JournalEntryModel.init()]);
}, 120000);

afterAll(async () => {
  await mongoose.disconnect();
  await replica?.stop();
});

it('guarda la misma precisión en la factura, el asiento y la salida de inventario', async () => {
  const tenantId = 'constructora';
  const product = await createProduct(tenantId, {
    sku: 'A', barcode: 'A', name: 'Arena', costo: 0, precio: 100.005, stockMinimo: 0, initialStock: 2
  });
  const invoice = await createInvoice({
    tenantId, number: 'V-001', customer: { id: 'C', name: 'Cliente' }, issuedAt: new Date(),
    items: [{ productId: product.id, sku: product.sku, quantity: 1.23455, unitPrice: 1, lineTotal: 1, taxRate: 0.16 }]
  });
  expect(await InvoiceModel.findById(invoice.id).lean()).toMatchObject({
    items: [{ quantity: 1.2346, unitPrice: 100.01, lineTotal: 143.23 }],
    subtotal: 123.47, impuestos: 19.76, total: 143.23
  });
  expect(await JournalEntryModel.findOne({ tenantId }).lean()).toMatchObject({
    lines: [{ debit: 143.23 }, { credit: 123.47 }, { credit: 19.76 }]
  });
  expect(await StockMovementModel.findOne({ tenantId, type: 'SALIDA' }).lean()).toMatchObject({ quantity: 1.2346 });
});
