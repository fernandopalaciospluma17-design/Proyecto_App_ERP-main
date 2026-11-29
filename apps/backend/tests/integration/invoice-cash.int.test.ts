import { createTestUser } from '../helpers/user.js';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createProduct } from '../../src/modules/inventory/inventory.service.js';
import { StockBalanceModel } from '../../src/modules/inventory/stock-balance.model.js';
import { StockMovementModel } from '../../src/modules/inventory/stock-movement.model.js';
import { InvoiceModel } from '../../src/modules/sales/invoice.model.js';
import { createInvoice, updateInvoiceStatus } from '../../src/modules/sales/sales.service.js';
import { JournalEntryModel } from '../../src/modules/accounting/journal.model.js';
import { AuditLogModel } from '../../src/modules/audit/audit.model.js';
import { CashMovementModel } from '../../src/modules/finance/cash-movement.model.js';

const auditWrites = vi.spyOn(AuditLogModel, 'create');
const userIds = new Map<string, string>();
let replica: MongoMemoryReplSet;
let server: Server;
let base: string;
const secret = 'clave-local-de-pruebas'.repeat(2);
const tenantId = 'constructora';

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replica.getUri();
  vi.stubEnv('MONGODB_URI', uri);
  vi.stubEnv('JWT_SECRET', secret);
  await mongoose.connect(uri);
  userIds.set('accounting', await createTestUser('constructora', 'accounting'));
  userIds.set('inventory', await createTestUser('constructora', 'inventory'));
  userIds.set('sales', await createTestUser('otra', 'sales'));
  const { createApp } = await import('../../src/app.js');
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
}, 120000);

afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  // El middleware inicia la escritura de auditoría al terminar la respuesta HTTP.
  await Promise.all(auditWrites.mock.results.map(result => result.value));
  auditWrites.mockRestore();
  await mongoose.disconnect();
  await replica?.stop();
  vi.unstubAllEnvs();
});

async function sale(number: string, price = 100) {
  const product = await createProduct(tenantId, {
    sku: number, barcode: number, name: number, costo: 0, precio: price, stockMinimo: 0, initialStock: 2
  });
  const invoice = await createInvoice({
    tenantId, number, customer: { id: 'C', name: 'Cliente' }, issuedAt: new Date(),
    items: [{ productId: product.id, sku: number, quantity: 1, taxRate: 0.16 }]
  });
  return { id: String(invoice.id), productId: product.id, number };
}

function patch(id: string, status: string, role = 'accounting', company = tenantId) {
  const token = jwt.sign({ sub: userIds.get(role), tenantId: company, roles: [role] }, secret);
  return fetch(base + '/api/sales/invoices/' + id + '/status', {
    method: 'PATCH', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });
}

it('registra un solo ingreso ante cobros simultáneos y compensa la cancelación una sola vez', async () => {
  const { id, productId, number } = await sale('V-1');
  const key = { tenantId, sourceId: id };
  const payments = await Promise.all([patch(id, 'paid'), patch(id, 'paid')]);
  expect(payments.map(r => r.status)).toEqual([200, 200]);
  const income = await CashMovementModel.findOne(key).lean();
  expect(income).toMatchObject({ amount: 116, type: 'income', sourceType: 'invoice', createdBy: userIds.get('accounting') });
  expect(await CashMovementModel.countDocuments(key)).toBe(1);
  const cancellations = await Promise.all([patch(id, 'cancelled'), patch(id, 'cancelled')]);
  expect(cancellations.map(r => r.status).sort()).toEqual([200, 422]);
  const movements = await CashMovementModel.find(key).sort({ sourceType: 1 }).lean();
  expect(movements).toHaveLength(2);
  expect(movements[0]).toEqual(income);
  expect(movements[1]).toMatchObject({ sourceType: 'invoice-cancel', type: 'expense', amount: income!.amount, createdBy: userIds.get('accounting') });
  expect(await StockBalanceModel.findOne({ tenantId, productId })).toMatchObject({ currentStock: 2 });
  expect(await JournalEntryModel.countDocuments({ tenantId, glosa: 'Cancelación factura ' + number })).toBe(1);
});

it('revierte el cambio de estado si falla la escritura del ingreso', async () => {
  const { id } = await sale('V-2');
  const fail = vi.spyOn(CashMovementModel, 'create').mockRejectedValueOnce(new Error('fallo de caja'));
  try {
    await expect(updateInvoiceStatus(tenantId, id, 'paid')).rejects.toThrow('fallo de caja');
  } finally {
    fail.mockRestore();
  }
  expect(await InvoiceModel.findById(id)).toMatchObject({ status: 'pending', paidAt: null });
  expect(await CashMovementModel.countDocuments({ tenantId, sourceId: id })).toBe(0);
  expect((await patch(id, 'paid')).status).toBe(200);
});

it('revierte egreso, inventario y factura si falla el asiento de cancelación', async () => {
  const { id, productId, number } = await sale('V-3');
  const paid = await updateInvoiceStatus(tenantId, id, 'paid');
  const fail = vi.spyOn(JournalEntryModel, 'create').mockRejectedValueOnce(new Error('fallo de asiento'));
  try {
    await expect(updateInvoiceStatus(tenantId, id, 'cancelled')).rejects.toThrow('fallo de asiento');
  } finally {
    fail.mockRestore();
  }
  expect(await InvoiceModel.findById(id)).toMatchObject({ status: 'paid', paidAt: paid.paidAt });
  expect(await CashMovementModel.countDocuments({ tenantId, sourceId: id })).toBe(1);
  expect(await StockBalanceModel.findOne({ tenantId, productId })).toMatchObject({ currentStock: 1 });
  expect(await StockMovementModel.countDocuments({ tenantId, referenceId: 'CANCELACION:' + number })).toBe(0);
  expect(await JournalEntryModel.countDocuments({ tenantId, glosa: 'Cancelación factura ' + number })).toBe(0);
  expect((await patch(id, 'cancelled')).status).toBe(200);
});

it('valida rol, empresa y estado, y cancela una pendiente sin movimientos de caja', async () => {
  const { id } = await sale('V-4');
  expect((await patch(id, 'paid', 'inventory')).status).toBe(403);
  expect((await patch(id, 'paid', 'sales', 'otra')).status).toBe(404);
  expect((await patch(id, 'invalido')).status).toBe(422);
  expect((await patch(id, 'cancelled')).status).toBe(200);
  expect((await patch(id, 'paid')).status).toBe(422);
  expect(await CashMovementModel.countDocuments({ sourceId: id })).toBe(0);
});

it('recupera el ingreso faltante de una pagada heredada usando su fecha de cobro', async () => {
  const { id } = await sale('V-5');
  const paidAt = new Date('2026-01-10T12:00:00Z');
  await InvoiceModel.updateOne({ _id: id }, { status: 'paid', paidAt });
  await Promise.all([updateInvoiceStatus(tenantId, id, 'paid'), updateInvoiceStatus(tenantId, id, 'paid')]);
  await updateInvoiceStatus(tenantId, id, 'cancelled');
  expect(await CashMovementModel.findOne({ tenantId, sourceId: id, sourceType: 'invoice' }))
    .toMatchObject({ type: 'income', amount: 116, occurredAt: paidAt });
  expect(await CashMovementModel.countDocuments({ tenantId, sourceId: id })).toBe(2);
});

it('permite cobrar y cancelar una factura gratuita sin registrar dinero', async () => {
  const { id } = await sale('V-6', 0);
  await updateInvoiceStatus(tenantId, id, 'paid');
  await updateInvoiceStatus(tenantId, id, 'cancelled');
  expect(await CashMovementModel.countDocuments({ sourceId: id })).toBe(0);
});

it('admite varios movimientos manuales y exige unicidad para una misma referencia', async () => {
  const manual = { tenantId, type: 'income', amount: 1, category: 'Otros', concept: 'Ingreso manual', occurredAt: new Date(), createdBy: 'cajera' };
  await CashMovementModel.create([manual, manual]);
  const referenced = { ...manual, sourceType: 'invoice', sourceId: 'referencia' };
  await CashMovementModel.create(referenced);
  await expect(CashMovementModel.create(referenced)).rejects.toMatchObject({ code: 11000 });
});

it('resuelve un cobro simultáneo a la cancelación sin dejar saldo neto ni duplicar la reposición', async () => {
  const { id, productId } = await sale('V-7');
  const [pay, cancel] = await Promise.all([patch(id, 'paid'), patch(id, 'cancelled')]);
  expect(cancel.status).toBe(200);
  expect([200, 422]).toContain(pay.status);
  const key = { tenantId, sourceId: id };
  const expected = pay.status === 200 ? 1 : 0;
  expect(await CashMovementModel.countDocuments({ ...key, type: 'income', amount: 116 })).toBe(expected);
  expect(await CashMovementModel.countDocuments({ ...key, type: 'expense', amount: 116 })).toBe(expected);
  expect(await CashMovementModel.countDocuments(key)).toBe(2 * expected);
  expect(await InvoiceModel.findById(id)).toMatchObject({ status: 'cancelled' });
  expect(await StockBalanceModel.findOne({ tenantId, productId })).toMatchObject({ currentStock: 2 });
});

it('mantiene la factura pagada si faltan la fecha y el ingreso históricos', async () => {
  const { id } = await sale('V-8');
  await InvoiceModel.updateOne({ _id: id }, { status: 'paid', paidAt: null });
  expect((await patch(id, 'cancelled')).status).toBe(422);
  expect(await InvoiceModel.findById(id)).toMatchObject({ status: 'paid' });
  expect(await CashMovementModel.countDocuments({ tenantId, sourceId: id })).toBe(0);
});
