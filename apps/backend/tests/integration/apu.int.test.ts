import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { ProductModel } from '../../src/modules/inventory/product.model.js';
import { AuditLogModel } from '../../src/modules/audit/audit.model.js';
import { ProjectModel } from '../../src/modules/projects/project.model.js';
import { createTestUser } from '../helpers/user.js';

let replica: MongoMemoryReplSet;
let server: Server;
let base: string;
let admin: string;
let resident: string;
let foreignAdmin: string;
let productId: string;
let unitId: string;
let conceptId: string;
const params = { herramientaPctMO: 0, indirectoPct: 10, financiamientoPct: 0, utilidadPct: 0, cargosAdicionalesPct: 0 };

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replica.getUri();
  const secret = 'secreto-exclusivo-de-prueba'.repeat(2);
  vi.stubEnv('MONGODB_URI', uri);
  vi.stubEnv('JWT_SECRET', secret);
  await mongoose.connect(uri);
  const { createApp } = await import('../../src/app.js');
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const sign = (id: string, tenantId: string) => jwt.sign({ sub: id, tenantId }, secret);
  admin = sign(await createTestUser('a', 'admin'), 'a');
  resident = sign(await createTestUser('a', 'residente'), 'a');
  foreignAdmin = sign(await createTestUser('b', 'admin'), 'b');
  productId = String((await ProductModel.create({ tenantId: 'a', sku: 'MAT', barcode: '123', name: 'Material', costo: 1, precio: 1, stockMinimo: 0 }))._id);
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api';
}, 120000);

afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  await new Promise(resolve => setTimeout(resolve, 300));
  await mongoose.disconnect();
  await replica?.stop();
  vi.unstubAllEnvs();
});

function request(path: string, token: string, method = 'GET', body?: unknown) {
  return fetch(base + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
}

it('configura unidades e insumos por empresa y calcula con costos del servidor', async () => {
  expect((await request('/unidades', resident, 'POST', { clave: 'm3', nombre: 'Metro cúbico', decimales: 4 })).status).toBe(403);
  const created = await request('/unidades', admin, 'POST', { clave: 'm3', nombre: 'Metro cúbico', decimales: 4 });
  expect(created.status).toBe(201);
  const unit = (await created.json()).data;
  unitId = unit.id;
  const config = { unidadId: unit.id, tipo: 'material', costoReferencia: 100 };
  expect((await request('/inventory/products/' + productId + '/insumo', foreignAdmin, 'PATCH', config)).status).toBe(404);
  expect((await request('/inventory/products/' + productId + '/insumo', admin, 'PATCH', config)).status).toBe(200);
  const body = { lineas: [{ insumoId: productId, consumo: 2 }], parametros: params };
  expect((await request('/apu/calcular', resident, 'POST', body)).status).toBe(403);
  expect((await request('/apu/calcular', foreignAdmin, 'POST', body)).status).toBe(422);
  const response = await request('/apu/calcular', admin, 'POST', body);
  expect(response.status).toBe(200);
  expect((await response.json()).data).toEqual({ costoDirecto: 200, precioUnitario: 220 });
  expect((await request('/apu/calcular', admin, 'POST', { ...body, lineas: [{ ...body.lineas[0], costoUnitario: 1 }] })).status).toBe(422);
  await vi.waitFor(async () => expect(await AuditLogModel.countDocuments({})).toBe(8));
});

it('guarda versiones inmutables y revierte el contador ante un insumo inválido', async () => {
  const conceptResponse = await request('/apu/conceptos', admin, 'POST', { clave: 'CON-1', descripcion: 'Concepto', unidadId: unitId });
  expect(conceptResponse.status).toBe(201);
  const concept = (await conceptResponse.json()).data;
  conceptId = concept.id;
  const path = '/apu/conceptos/' + concept.id + '/versiones';
  const body = { lineas: [{ insumoId: productId, consumo: 2 }], parametros: params };
  expect((await request(path, resident, 'POST', body)).status).toBe(403);
  expect((await request(path, foreignAdmin, 'POST', body)).status).toBe(404);
  expect((await request(path, admin, 'POST', { ...body, lineas: [{ insumoId: '0123456789abcdef01234567', consumo: 1 }] })).status).toBe(422);
  const firstResponse = await request(path, admin, 'POST', body);
  expect(firstResponse.status).toBe(201);
  const first = (await firstResponse.json()).data;
  expect(first).toMatchObject({ version: 1, precioUnitario: 220, lineas: [{ costoUnitarioSnap: 100 }] });
  await ProductModel.updateOne({ _id: productId, tenantId: 'a' }, { $set: { costoReferencia: 150 } });
  const secondResponse = await request(path, admin, 'POST', body);
  expect(secondResponse.status).toBe(201);
  const second = (await secondResponse.json()).data;
  expect(second).toMatchObject({ version: 2, precioUnitario: 330, lineas: [{ costoUnitarioSnap: 150 }] });
  expect((await request(path + '/' + first.id + '/activar', admin, 'POST')).status).toBe(200);
  const versions = await (await request(path, resident)).json();
  expect(versions.data).toHaveLength(2);
  expect(versions.data[1]).toMatchObject({ version: 1, precioUnitario: 220, lineas: [{ costoUnitarioSnap: 100 }] });
  expect((await request(path, foreignAdmin)).status).toBe(404);
  const concurrent = await Promise.all([request(path, admin, 'POST', body), request(path, admin, 'POST', body)]);
  expect(concurrent.map(response => response.status)).toEqual([201, 201]);
  const concurrentVersions = await Promise.all(concurrent.map(response => response.json()));
  expect(concurrentVersions.map(result => result.data.version).sort()).toEqual([3, 4]);
  await vi.waitFor(async () => expect(await AuditLogModel.countDocuments({})).toBe(17));
});

it('calcula y conserva un presupuesto por obra y revierte la numeración si falla', async () => {
  const project = await ProjectModel.create({ tenantId: 'a', name: 'Obra de prueba' });
  const path = '/projects/' + project.id + '/presupuestos';
  const body = { partidas: [{ conceptoId: conceptId, cantidad: 1.5 }], ivaPct: 16 };
  expect((await request(path, resident, 'POST', body)).status).toBe(403);
  expect((await request(path, foreignAdmin, 'POST', body)).status).toBe(404);
  expect((await request(path, admin, 'POST', { ...body, partidas: [{ conceptoId: '0123456789abcdef01234567', cantidad: 1 }] })).status).toBe(422);
  expect((await request(path, admin, 'POST', { ...body, partidas: [{ ...body.partidas[0], precioUnitario: 1 }] })).status).toBe(422);
  const response = await request(path, admin, 'POST', body);
  expect(response.status).toBe(201);
  const budget = (await response.json()).data;
  expect(budget).toMatchObject({ version: 1, estado: 'borrador', subtotal: 330, iva: 52.8, total: 382.8, partidas: [{ apuVersion: 1, precioUnitario: 220, importe: 330 }] });
  expect((await request(path + '/' + budget.id + '/aprobar', admin, 'POST')).status).toBe(200);
  expect((await request(path + '/' + budget.id + '/aprobar', admin, 'POST')).status).toBe(409);
  expect((await request(path + '/' + budget.id, admin, 'PATCH', body)).status).toBe(404);
  expect((await (await request(path, admin)).json()).data[0]).toMatchObject({ estado: 'aprobado', total: 382.8 });
  expect(await AuditLogModel.exists({ tenantId: 'a', action: 'APROBAR', resource: 'presupuesto/' + budget.id, 'changes.after.estado': 'aprobado' })).toBeTruthy();
  await vi.waitFor(async () => expect(await AuditLogModel.countDocuments({})).toBeGreaterThanOrEqual(26));
});
