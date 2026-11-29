import { createTestUser } from '../helpers/user.js';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { adjustStock, createProduct, deleteProduct } from '../../src/modules/inventory/inventory.service.js';
import { ProductModel } from '../../src/modules/inventory/product.model.js';
import { StockMovementModel } from '../../src/modules/inventory/stock-movement.model.js';
import { StockBalanceModel } from '../../src/modules/inventory/stock-balance.model.js';

describe('baja de productos', () => {
  const userIds = new Map<string, string>();
  let replica: MongoMemoryReplSet;
  let server: Server;
  let base: string;
  const tenant = 'empresa-a';
  const secret = 'clave-local-de-pruebas'.repeat(2);

  beforeAll(async () => {
    replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const uri = replica.getUri();
    vi.stubEnv('MONGODB_URI', uri);
    vi.stubEnv('JWT_SECRET', secret);
    await mongoose.connect(uri);
    userIds.set('inventory', await createTestUser('empresa-a', 'inventory'));
    userIds.set('sales', await createTestUser('empresa-a', 'sales'));
    userIds.set('admin', await createTestUser('empresa-b', 'admin'));
    const { createApp } = await import('../../src/app.js');
    await Promise.all([ProductModel.init(), StockBalanceModel.init(), StockMovementModel.init()]);
    server = createApp().listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/inventory/products';
  }, 120000);

  afterAll(async () => {
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
    await mongoose.disconnect();
    await replica?.stop();
    vi.unstubAllEnvs();
  });

  function request(path: string, method = 'GET', role = 'inventory', tenantId = tenant) {
    const token = jwt.sign({ sub: userIds.get(role), tenantId, roles: [role] }, secret);
    return fetch(base + path, { method, headers: { Authorization: 'Bearer ' + token } });
  }

  function product(sku: string, initialStock = 0) {
    return createProduct(tenant, { sku, barcode: sku, name: sku, costo: 10, precio: 15, stockMinimo: 0, initialStock });
  }

  it('conserva los movimientos completos aunque el saldo vuelva a cero y se repita la baja', async () => {
    const item = await product('con-historia', 2);
    await adjustStock(tenant, item.id, { quantity: -2, reason: 'Salida completa' });
    const key = { tenantId: tenant, productId: item.id };
    const history = await StockMovementModel.find(key).sort({ _id: 1 }).lean();
    expect(history).toHaveLength(2);
    for (let i = 0; i < 2; i++) expect((await request('/' + item.id, 'DELETE')).status).toBe(200);
    expect(await StockMovementModel.find(key).sort({ _id: 1 }).lean()).toEqual(history);
    expect(await StockBalanceModel.findOne(key)).toMatchObject({ currentStock: 0 });
    for (const flag of ['', '&includeInactive=false', '&includeInactive=true']) {
      const response = await request('?search=con-historia' + flag);
      const { data, meta } = await response.json();
      const expected = flag.endsWith('true') ? 1 : 0;
      expect(meta.total).toBe(expected);
      expect(data).toHaveLength(expected);
      if (expected) expect(data[0]).toMatchObject({ id: item.id, isActive: false });
    }
    await expect(adjustStock(tenant, item.id, { quantity: 1, reason: 'Prueba' })).rejects.toMatchObject({ statusCode: 404 });
  });

  it('elimina el producto vacío y su saldo auxiliar', async () => {
    const item = await product('vacio');
    await deleteProduct(tenant, item.id.toUpperCase());
    expect(await ProductModel.exists({ _id: item.id })).toBeNull();
    expect(await StockBalanceModel.exists({ tenantId: tenant, productId: item.id })).toBeNull();
  });

  it('conserva las existencias heredadas aunque falte el movimiento de origen', async () => {
    const item = await product('saldo-heredado');
    await StockBalanceModel.updateOne({ tenantId: tenant, productId: item.id }, { currentStock: 3, productId: item.id.toUpperCase() });
    await deleteProduct(tenant, item.id);
    expect(await ProductModel.findById(item.id)).toMatchObject({ isActive: false });
    expect(await StockBalanceModel.findOne({ productId: item.id.toUpperCase() })).toMatchObject({ currentStock: 3 });
  });

  it('considera activo al producto anterior al cambio y valida rol, empresa y parámetros', async () => {
    const item = await product('anterior');
    await ProductModel.collection.updateOne({ _id: new mongoose.Types.ObjectId(item.id) }, { $unset: { isActive: '' } });
    const { data } = await (await request('?search=anterior')).json();
    expect(data).toMatchObject([{ id: item.id, isActive: true }]);
    expect((await request('/' + item.id, 'DELETE', 'sales')).status).toBe(403);
    expect((await request('/' + item.id, 'DELETE', 'admin', 'empresa-b')).status).toBe(404);
    expect((await request('/invalido', 'DELETE')).status).toBe(422);
    expect((await request('?includeInactive=no')).status).toBe(422);
    expect(await ProductModel.exists({ _id: item.id })).toBeTruthy();
  });

  it('revierte la baja y el saldo si falla el borrado final', async () => {
    const item = await product('rollback');
    const failure = vi.spyOn(ProductModel, 'deleteOne').mockImplementationOnce(() => { throw new Error('fallo simulado'); });
    try {
      await expect(deleteProduct(tenant, item.id)).rejects.toThrow('fallo simulado');
    } finally {
      failure.mockRestore();
    }
    expect(await ProductModel.findById(item.id)).toMatchObject({ isActive: true });
    expect(await StockBalanceModel.findOne({ productId: item.id })).toMatchObject({ currentStock: 0 });
  });

  it('serializa la baja y el ajuste sin dejar movimientos huérfanos', async () => {
    const item = await product('concurrente');
    const [adjusted, removed] = await Promise.allSettled([
      adjustStock(tenant, item.id, { quantity: 1, reason: 'Recepción' }),
      deleteProduct(tenant, item.id)
    ]);
    expect(removed.status).toBe('fulfilled');
    const key = { tenantId: tenant, productId: item.id };
    if (adjusted.status === 'fulfilled') {
      expect(await ProductModel.findById(item.id)).toMatchObject({ isActive: false });
      expect(await StockBalanceModel.findOne(key)).toMatchObject({ currentStock: 1 });
      expect(await StockMovementModel.countDocuments(key)).toBe(1);
    } else {
      expect(adjusted.reason).toMatchObject({ statusCode: 404 });
      expect(await ProductModel.exists({ _id: item.id })).toBeNull();
      expect(await StockBalanceModel.exists(key)).toBeNull();
      expect(await StockMovementModel.exists(key)).toBeNull();
    }
  });
});
