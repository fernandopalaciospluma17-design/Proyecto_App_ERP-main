import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { ContactModel } from '../../src/modules/contacts/contact.model.js';
import { AuditLogModel } from '../../src/modules/audit/audit.model.js';
import { createTestUser } from '../helpers/user.js';

let replica: MongoMemoryReplSet;
let server: Server;
let base: string;
let admin: string;
let foreign: string;
let resident: string;

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replica.getUri();
  const secret = 'secreto-exclusivo-de-prueba'.repeat(2);
  vi.stubEnv('MONGODB_URI', uri); vi.stubEnv('JWT_SECRET', secret);
  await mongoose.connect(uri);
  const { createApp } = await import('../../src/app.js');
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const sign = (id: string, tenantId: string) => jwt.sign({ sub: id, tenantId }, secret);
  admin = sign(await createTestUser('a', 'admin'), 'a');
  foreign = sign(await createTestUser('b', 'admin'), 'b');
  resident = sign(await createTestUser('a', 'residente'), 'a');
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/contacts';
}, 120000);
afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  await new Promise(resolve => setTimeout(resolve, 300));
  await mongoose.disconnect(); await replica?.stop(); vi.unstubAllEnvs();
});
function request(path: string, token: string, method = 'GET', body?: unknown) {
  return fetch(base + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
it('crea, filtra y desactiva subcontratistas sin perder el registro', async () => {
  const input = { name: 'Constructora de apoyo', type: 'Subcontratista', contacto: 'Ana', especialidad: 'Cimentación' };
  expect((await request('', resident, 'POST', input)).status).toBe(403);
  expect((await request('', admin, 'POST', { ...input, type: 'desconocido' })).status).toBe(422);
  const response = await request('', admin, 'POST', input);
  expect(response.status).toBe(201);
  const item = (await response.json()).data;
  expect(item).toMatchObject(input);
  expect((await (await request('?type=Subcontratista', admin)).json()).meta.total).toBe(1);
  expect((await (await request('?type=Cliente', admin)).json()).meta.total).toBe(0);
  expect((await (await request('?type=Subcontratista', foreign)).json()).meta.total).toBe(0);
  expect((await request('/' + item.id, foreign, 'DELETE')).status).toBe(404);
  expect((await request('/' + item.id, admin, 'DELETE')).status).toBe(200);
  expect(await ContactModel.findById(item.id).lean()).toMatchObject({ isActive: false });
  expect((await (await request('?type=Subcontratista', admin)).json()).meta.total).toBe(0);
  await vi.waitFor(async () => expect(await AuditLogModel.countDocuments({})).toBe(5));
});
