import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { ProjectModel } from '../../src/modules/projects/project.model.js';
import { PurchaseModel } from '../../src/modules/purchases/purchase.model.js';
import { CashMovementModel } from '../../src/modules/finance/cash-movement.model.js';
import { AuditLogModel } from '../../src/modules/audit/audit.model.js';
import { InvoiceModel } from '../../src/modules/sales/invoice.model.js';
import { ContactModel } from '../../src/modules/contacts/contact.model.js';
import { ProductModel } from '../../src/modules/inventory/product.model.js';
import { createTestUser } from '../helpers/user.js';

let replica: MongoMemoryReplSet;
let server: Server;
let base: string;
let token: string;
let salesToken: string;
const date = new Date('2026-01-01T00:00:00Z');
async function seed(tenantId: string, n: number) {
  const name = tenantId + n;
  await Promise.all([
    ProjectModel.create({ tenantId, name }),
    PurchaseModel.create({ tenantId, number: name, supplier: { id: name, name }, items: [], total: n }),
    CashMovementModel.create({ tenantId, type: 'income', category: 'Venta', concept: name, amount: n, occurredAt: date, createdBy: 'sistema' }),
    AuditLogModel.create({ tenantId, userId: 'sistema', action: 'POST', resource: name, statusCode: 201, timestamp: date }),
    InvoiceModel.create({ tenantId, number: name, customer: { id: name, name }, items: [], subtotal: n, impuestos: 0, total: n, issuedAt: date }),
    ProductModel.create({ tenantId, sku: name, barcode: name, name: 'Producto', costo: 1, precio: 2, stockMinimo: 0 }),
    ContactModel.create({ tenantId, name: 'Contacto' })
  ]);
}

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replica.getUri();
  const secret = 'solo-para-esta-prueba'.repeat(2);
  vi.stubEnv('MONGODB_URI', uri);
  vi.stubEnv('JWT_SECRET', secret);
  await mongoose.connect(uri);
  const { createApp } = await import('../../src/app.js');
  const tenantId = 'constructora';
  token = jwt.sign({ sub: await createTestUser(tenantId, 'admin'), tenantId }, secret);
  salesToken = jwt.sign({ sub: await createTestUser(tenantId, 'sales'), tenantId }, secret);
  await createTestUser('otra', 'admin');
  await seed(tenantId, 1);
  await seed(tenantId, 2);
  await seed('otra', 100);
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/';
}, 120000);

afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  await mongoose.disconnect();
  await replica?.stop();
  vi.unstubAllEnvs();
});

function request(path: string, bearer = token) {
  return fetch(base + path, { headers: { Authorization: 'Bearer ' + bearer } });
}

it.each(['projects', 'purchases', 'finance', 'team', 'activity', 'sales/invoices', 'contacts', 'inventory/products'])(
  '%s pagina dentro de la empresa y rechaza un límite de 1000', async path => {
    const ids = [];
    for (const page of [1, 2, 3]) {
      const response = await request(path + '?page=' + page + '&limit=1');
      expect(response.status).toBe(200);
      const { data, meta, summary } = await response.json();
      expect(meta).toEqual({ page, limit: 1, total: 2, totalPages: 2 });
      const items = path === 'finance' ? data.items : data;
      expect(items).toHaveLength(page <= 2 ? 1 : 0);
      if (items.length) ids.push(items[0].id);
      if (path === 'finance') expect(data.summary).toEqual({ income: 3, expense: 0, balance: 3 });
      if (path === 'sales/invoices') expect(summary).toEqual({ sales: 3, receivables: 3 });
      if (path === 'purchases') expect(summary).toEqual({ committed: 3 });
      if (path === 'team') expect(summary).toEqual({ active: 2 });
      if (path === 'activity') expect(summary).toEqual({ successful: 2 });
    }
    expect(new Set(ids).size).toBe(2);
    expect((await request(path + '?limit=1000')).status).toBe(422);
  }
);

it('conserva los roles y valida la página antes de consultar MongoDB', async () => {
  expect((await request('team?page=2', salesToken)).status).toBe(403);
  expect((await request('finance?page=0')).status).toBe(422);
});
