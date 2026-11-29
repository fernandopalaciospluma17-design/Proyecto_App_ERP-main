import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

describe('rutas públicas del ERP', () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    vi.stubEnv('MONGODB_URI', 'mongodb://127.0.0.1:27017/test');
    vi.stubEnv('JWT_SECRET', 'x'.repeat(32));
    const { createApp } = await import('../src/app.js');
    server = createApp().listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it.each([
    ['GET', '/api/store/empresa/products'],
    ['GET', '/api/store/empresa/info'],
    ['GET', '/api/store/product-images/123'],
    ['POST', '/api/store/empresa/orders']
  ])('%s %s devuelve 404', async (method, path) => {
    expect((await fetch(base + path, { method })).status).toBe(404);
  });

  it('mantiene salud pública y protege inventario y documentos', async () => {
    expect((await fetch(base + '/health')).status).toBe(200);
    expect((await fetch(base + '/api/inventory/products')).status).toBe(401);
    expect((await fetch(base + '/api/documents/export.pdf')).status).toBe(401);
  });

  it('acepta solicitudes públicas de login y exige sesión para el perfil', async () => {
    const login = await fetch(base + '/api/auth/login', { method: 'POST' });
    expect(login.status).toBe(422);
    expect((await fetch(base + '/api/auth/me')).status).toBe(401);
  });
});
