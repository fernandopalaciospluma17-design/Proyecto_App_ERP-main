import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { CounterModel } from '../../src/core/folios/counter.model.js';
import { nextFolio } from '../../src/core/folios/next-folio.js';
import { withTransaction } from '../../src/core/database/transaction.helper.js';
import { AppError } from '../../src/core/errors/app-error.js';
import { ContactModel } from '../../src/modules/contacts/contact.model.js';
import { ProductModel } from '../../src/modules/inventory/product.model.js';
import { PurchaseModel } from '../../src/modules/purchases/purchase.model.js';
import { AuditLogModel } from '../../src/modules/audit/audit.model.js';
import { createTestUser } from '../helpers/user.js';

let replica: MongoMemoryReplSet;
let server: Server;
let base: string;
const secret = 'solo-para-pruebas-locales'.repeat(2);
const tenantId = 'constructora';
let token: string;
let otherToken: string;
let salesToken: string;
let supplierId: string;
let productId: string;
const auditWrites = vi.spyOn(AuditLogModel, 'create');
const year = Number(new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'America/Mexico_City' }).format(new Date()));

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replica.getUri();
  vi.stubEnv('MONGODB_URI', uri);
  vi.stubEnv('JWT_SECRET', secret);
  await mongoose.connect(uri);
  const { createApp } = await import('../../src/app.js');
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  token = jwt.sign({ sub: await createTestUser(tenantId, 'purchasing'), tenantId }, secret);
  otherToken = jwt.sign({ sub: await createTestUser('otra', 'admin'), tenantId: 'otra' }, secret);
  salesToken = jwt.sign({ sub: await createTestUser(tenantId, 'sales'), tenantId }, secret);
  supplierId = (await ContactModel.create({ tenantId, name: 'Proveedor local', type: 'Proveedor' })).id;
  productId = (await ProductModel.create({ tenantId, sku: 'A', barcode: 'A', name: 'Arena', costo: 1, precio: 2, stockMinimo: 0 })).id;
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/purchases';
}, 120000);

afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  await Promise.all(auditWrites.mock.results.map(result => result.value));
  auditWrites.mockRestore();
  await mongoose.disconnect();
  await replica?.stop();
  vi.unstubAllEnvs();
});

function order(bearer = token) {
  return fetch(base, {
    method: 'POST', headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
    body: JSON.stringify({ supplierId, items: [{ productId, quantity: 2, unitCost: 3 }] })
  });
}

it('crea veinte órdenes simultáneas con folios consecutivos desde un contador nuevo', async () => {
  const responses = await Promise.all(Array.from({ length: 20 }, () => order()));
  expect(responses.map(r => r.status)).toEqual(Array(20).fill(201));
  const numbers = await Promise.all(responses.map(async r => (await r.json()).data.number));
  const expected = Array.from({ length: 20 }, (_, i) => 'OC-' + year + '-' + String(i + 1).padStart(6, '0'));
  expect(numbers.sort()).toEqual(expected);
  expect(await PurchaseModel.countDocuments({ tenantId, number: { $in: expected } })).toBe(20);
  expect(await CounterModel.findOne({ tenantId, serie: 'OC', anio: year }).lean()).toMatchObject({ seq: 20 });
}, 30000);

it('reutiliza el siguiente folio si falla la escritura de la orden', async () => {
  const key = { tenantId, serie: 'OC', anio: year };
  const previous = (await CounterModel.findOne(key).lean())?.seq ?? 0;
  const fail = vi.spyOn(PurchaseModel.prototype, 'save').mockRejectedValueOnce(new AppError(409, 'Fallo simulado'));
  try {
    expect((await order()).status).toBe(409);
  } finally {
    fail.mockRestore();
  }
  expect((await CounterModel.findOne(key).lean())?.seq ?? 0).toBe(previous);
  const response = await order();
  expect(response.status).toBe(201);
  expect((await response.json()).data.number).toBe('OC-' + year + '-' + String(previous + 1).padStart(6, '0'));
});

it('separa empresa, serie y año y revierte la primera asignación al abortar', async () => {
  const company = 'empresa-independiente';
  await CounterModel.create({ tenantId: company, serie: 'OC', anio: year - 1, seq: 100 });
  await expect(withTransaction(async session => {
    await nextFolio(company, 'OC', session);
    throw new Error('abortar');
  })).rejects.toThrow('abortar');
  expect(await CounterModel.exists({ tenantId: company, serie: 'OC', anio: year })).toBeNull();
  const results = await Promise.all([
    withTransaction(session => nextFolio(company, 'OC', session)),
    withTransaction(session => nextFolio(company, 'POL-I', session)),
    withTransaction(session => nextFolio('segunda', 'OC', session))
  ]);
  expect(results).toEqual(['OC-' + year + '-000001', 'POL-I-' + year + '-000001', 'OC-' + year + '-000001']);
  expect(await CounterModel.findOne({ tenantId: company, anio: year - 1 }).lean()).toMatchObject({ seq: 100 });
});

it('exige una transacción y conserva la autorización y el aislamiento en compras', async () => {
  const session = await mongoose.startSession();
  try {
    await expect(nextFolio('sin-sesion-activa', 'OC', session)).rejects.toThrow('transacción activa');
  } finally {
    await session.endSession();
  }
  expect((await order(salesToken)).status).toBe(403);
  expect((await order(otherToken)).status).toBe(422);
  expect(await CounterModel.exists({ tenantId: { $in: ['sin-sesion-activa', 'otra'] } })).toBeNull();
});
