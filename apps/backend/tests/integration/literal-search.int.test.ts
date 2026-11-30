import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { ProductModel } from '../../src/modules/inventory/product.model.js';
import { ContactModel } from '../../src/modules/contacts/contact.model.js';
import { InvoiceModel } from '../../src/modules/sales/invoice.model.js';
import { createTestUser } from '../helpers/user.js';

let replica: MongoMemoryReplSet;
let server: Server;
let base: string;
let token: string;

async function fixtures(tenantId: string, tag: string) {
  const product = await ProductModel.create({
    tenantId, sku: 'SKU' + tag, barcode: 'BAR' + tag, name: 'Material' + tag, costo: 1, precio: 2, stockMinimo: 0
  });
  const contact = await ContactModel.create({
    tenantId, name: 'Cliente' + tag, email: 'correo' + tag + '@example.test', taxId: 'RFC' + tag
  });
  await InvoiceModel.create({
    tenantId, number: 'FAC' + tag, customer: { id: contact.id, name: 'Cliente' + tag },
    items: [{ productId: product.id, sku: product.sku, description: product.name, quantity: 1, unitPrice: 2 }],
    issuedAt: new Date(), subtotal: 2, impuestos: 0, total: 2
  });
}

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replica.getUri();
  const secret = 'clave-local-de-pruebas'.repeat(2);
  vi.stubEnv('MONGODB_URI', uri);
  vi.stubEnv('JWT_SECRET', secret);
  await mongoose.connect(uri);
  const { createApp } = await import('../../src/app.js');
  const tenantId = 'empresa-a';
  token = jwt.sign({ sub: await createTestUser(tenantId, 'sales'), tenantId }, secret);
  await fixtures(tenantId, '.*()');
  await fixtures(tenantId, '-comun');
  await fixtures('empresa-b', '.*()');
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
}, 120000);

afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  await mongoose.disconnect();
  await replica?.stop();
  vi.unstubAllEnvs();
});

it.each([
  ['/api/inventory/products', ['material', 'sku', 'bar']],
  ['/api/contacts', ['cliente', 'correo', 'rfc']],
  ['/api/sales/invoices', ['fac', 'cliente']]
] as const)('busca texto literal dentro de la empresa en %s', async (path, fields) => {
  async function search(text: string, page = 1) {
    const query = new URLSearchParams({ search: text, page: String(page), limit: '1' });
    const response = await fetch(base + path + '?' + query, { headers: { Authorization: 'Bearer ' + token } });
    expect(response.status).toBe(200);
    return response.json();
  }
  for (const field of fields) {
    const result = await search(field + '.*(');
    expect(result.data).toHaveLength(1);
    expect(result.meta).toMatchObject({ total: 1, totalPages: 1 });
  }
  expect((await search('.*()')).meta.total).toBe(1);
  expect((await search('[')).data).toEqual([]);
  const first = await search('');
  const second = await search('', 2);
  expect(first.meta).toMatchObject({ total: 2, totalPages: 2 });
  expect(second.data[0].id).not.toBe(first.data[0].id);
});
