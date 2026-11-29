import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { hashPassword } from '../../src/modules/auth/password.service.js';
import { UserModel } from '../../src/modules/auth/user.model.js';
import { createTestUser } from '../helpers/user.js';

let replica: MongoMemoryReplSet;
let server: Server;
let base: string;
let id: string;
const tenantId = 'empresa';
const secret = 'clave-local-de-pruebas'.repeat(2);

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replica.getUri();
  vi.stubEnv('MONGODB_URI', uri);
  vi.stubEnv('JWT_SECRET', secret);
  vi.stubEnv('RATE_LIMIT_WINDOW_MS', '60000');
  vi.stubEnv('RATE_LIMIT_MAX', '5');
  vi.stubEnv('AUTH_RATE_LIMIT_MAX', '2');
  await mongoose.connect(uri);
  id = await createTestUser(tenantId, 'inventory');
}, 120000);

beforeEach(async () => {
  const { createApp } = await import('../../src/app.js');
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  await UserModel.updateOne({ _id: id }, { isActive: true, roles: ['inventory'] });
});

afterEach(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
});

afterAll(async () => {
  await mongoose.disconnect();
  await replica?.stop();
  vi.unstubAllEnvs();
});

function products(token: string) {
  return fetch(base + '/api/inventory/products', { headers: { Authorization: 'Bearer ' + token } });
}

it('aplica los cambios de rol y la baja de usuario en la siguiente solicitud', async () => {
  const token = jwt.sign({ sub: id, tenantId, roles: ['inventory'] }, secret);
  expect((await products(token)).status).toBe(200);
  await UserModel.updateOne({ _id: id }, { roles: ['projects'] });
  expect((await products(token)).status).toBe(403);
  await UserModel.updateOne({ _id: id }, { roles: ['inventory'] });
  expect((await products(token)).status).toBe(200);
  await UserModel.updateOne({ _id: id }, { isActive: false });
  expect((await products(token)).status).toBe(401);
});

it('rechaza credenciales con empresa incorrecta, alcance documental o algoritmo no admitido', async () => {
  expect((await products(jwt.sign({ sub: id, tenantId: 'otra' }, secret))).status).toBe(401);
  expect((await products(jwt.sign({ sub: id, tenantId, scope: 'tenant-export' }, secret))).status).toBe(401);
  expect((await products(jwt.sign({ sub: id, tenantId }, secret, { algorithm: 'HS384' }))).status).toBe(401);
});

it('aplica límites independientes de autenticación y global, con cabeceras de seguridad', async () => {
  const me = () => fetch(base + '/api/auth/me');
  expect((await me()).status).toBe(401);
  expect((await me()).status).toBe(401);
  const limited = await me();
  expect(limited.status).toBe(429);
  expect(limited.headers.has('retry-after')).toBe(true);
  const health = () => fetch(base + '/health');
  const allowed = await health();
  expect(allowed.status).toBe(200);
  expect(allowed.headers.get('x-content-type-options')).toBe('nosniff');
  expect(allowed.headers.has('content-security-policy')).toBe(true);
  expect((await health()).status).toBe(200);
  expect((await health()).status).toBe(429);
});

it('responde 413 al superar el máximo de un MiB de JSON', async () => {
  const response = await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: 'a'.repeat(1024 * 1024) })
  });
  expect(response.status).toBe(413);
  expect(await response.json()).toMatchObject({ success: false });
});

it('permite iniciar sesión y consultar el perfil con el token emitido por la API', async () => {
  const password = 'solo-para-la-prueba';
  const user = await UserModel.findByIdAndUpdate(id, { passwordHash: await hashPassword(password) }).orFail();
  const login = await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password })
  });
  expect(login.status).toBe(200);
  const { data } = await login.json();
  const profile = await fetch(base + '/api/auth/me', { headers: { Authorization: 'Bearer ' + data.token } });
  expect(profile.status).toBe(200);
  expect(await profile.json()).toMatchObject({ success: true, data: { id, tenantId, roles: ['inventory'] } });
});
