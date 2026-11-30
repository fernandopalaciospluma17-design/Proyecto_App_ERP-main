import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { ProjectModel } from '../../src/modules/projects/project.model.js';
import { AuditLogModel } from '../../src/modules/audit/audit.model.js';
import { ObraAsignacionModel } from '../../src/modules/projects/obra-asignacion.model.js';
import { createTestUser } from '../helpers/user.js';

let replica: MongoMemoryReplSet;
let server: Server;
let base: string;
let admin: string;
let residente: string;
let otherUser: string;
let userId: string;
let obraId: string;
let otherObraId: string;

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replica.getUri();
  const secret = 'secreto-exclusivo-de-prueba'.repeat(2);
  vi.stubEnv('MONGODB_URI', uri);
  vi.stubEnv('JWT_SECRET', secret);
  await mongoose.connect(uri);
  const { createApp } = await import('../../src/app.js');
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  await ObraAsignacionModel.init();
  userId = await createTestUser('empresa-a', 'residente');
  const sign = (id: string, tenantId: string) => jwt.sign({ sub: id, tenantId }, secret);
  admin = sign(await createTestUser('empresa-a', 'admin'), 'empresa-a');
  residente = sign(userId, 'empresa-a');
  otherUser = await createTestUser('empresa-b', 'residente');
  obraId = String((await ProjectModel.create({ tenantId: 'empresa-a', name: 'Obra asignada' }))._id);
  otherObraId = String((await ProjectModel.create({ tenantId: 'empresa-a', name: 'Otra obra' }))._id);
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/projects';
}, 120000);

afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  // El middleware existente registra la auditoría después de terminar la respuesta.
  await new Promise(resolve => setTimeout(resolve, 300));
  await mongoose.disconnect();
  await replica?.stop();
  vi.unstubAllEnvs();
});

function request(path: string, token: string, method = 'GET', body?: unknown) {
  return fetch(base + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
}

it('valida permisos, empresa y asignación antes de permitir acceso a la obra', async () => {
  expect((await (await request('', residente)).json()).data).toHaveLength(0);
  expect((await request('/' + obraId, residente, 'PATCH', { name: 'Cambio' })).status).toBe(403);
  expect((await request('/' + obraId + '/team', residente, 'POST', { userId, rolEnObra: 'Residente' })).status).toBe(403);
  expect((await request('/' + obraId + '/team', admin, 'POST', { userId: otherUser, rolEnObra: 'Residente' })).status).toBe(404);
  expect((await request('/' + obraId + '/team', admin, 'POST', { userId: 'incorrecto', rolEnObra: 'Residente' })).status).toBe(422);
  expect((await request('/' + obraId + '/team', admin, 'POST', { userId, rolEnObra: 'Residente' })).status).toBe(201);
  const list = await (await request('', residente)).json();
  expect(list.data.map((item: { id: string }) => item.id)).toEqual([obraId]);
  expect((await request('/' + otherObraId, residente, 'PATCH', { name: 'Cambio' })).status).toBe(403);
  expect((await request('/' + obraId, residente, 'PATCH', { name: 'Cambio' })).status).toBe(200);
  await vi.waitFor(async () => expect(await AuditLogModel.countDocuments({ tenantId: 'empresa-a' })).toBe(7));
});

it('restringe los almacenes de obra a las asignaciones de cada usuario', async () => {
  const almacenes = base.replace('/projects', '/almacenes');
  const send = (token: string, body?: unknown) => fetch(almacenes, {
    method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  expect((await send(residente, { nombre: 'No autorizado', tipo: 'central' })).status).toBe(403);
  expect((await send(admin, { nombre: 'Inválido', tipo: 'obra', obraId: '123' })).status).toBe(422);
  const foreign = await ProjectModel.create({ tenantId: 'empresa-b', name: 'Obra ajena' });
  expect((await send(admin, { nombre: 'Otra empresa', tipo: 'obra', obraId: String(foreign._id) })).status).toBe(404);
  expect((await send(admin, { nombre: 'Central', tipo: 'central' })).status).toBe(201);
  expect((await send(admin, { nombre: 'Asignado', tipo: 'obra', obraId })).status).toBe(201);
  expect((await send(admin, { nombre: 'Ajeno', tipo: 'obra', obraId: otherObraId })).status).toBe(201);
  const visible = await (await send(residente)).json();
  expect(visible.data.map((item: { nombre: string }) => item.nombre)).toEqual(['Asignado']);
  expect((await (await send(admin)).json()).meta.total).toBe(3);
  await vi.waitFor(async () => expect(await AuditLogModel.countDocuments({ tenantId: 'empresa-a' })).toBe(13));
});

it('registra una bitácora inmutable solo para la obra asignada', async () => {
  const entry = { tipo: 'avance', texto: 'Colado de cimentación', fechaHecho: '2026-01-02T10:00:00Z' };
  expect((await request('/' + otherObraId + '/bitacora', residente, 'POST', entry)).status).toBe(403);
  expect((await request('/' + obraId + '/bitacora', residente, 'POST', { ...entry, tipo: 'incorrecto' })).status).toBe(422);
  const created = await request('/' + obraId + '/bitacora', residente, 'POST', entry);
  expect(created.status).toBe(201);
  const saved = (await created.json()).data;
  expect(saved).toMatchObject({ texto: entry.texto, autorId: userId });
  expect((await request('/' + obraId + '/bitacora?tipo=avance&limit=1', residente)).status).toBe(200);
  expect((await (await request('/' + obraId + '/bitacora?tipo=clima', residente)).json()).meta.total).toBe(0);
  expect((await request('/' + obraId + '/bitacora/' + saved.id, residente, 'PUT', entry)).status).toBe(404);
  expect((await request('/' + obraId + '/bitacora/' + saved.id, residente, 'DELETE')).status).toBe(404);
  await vi.waitFor(async () => expect(await AuditLogModel.countDocuments({ tenantId: 'empresa-a' })).toBe(18));
});
