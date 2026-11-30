import { describe, expect, it } from 'vitest';
import {
  CreateProjectInputSchema, UpdateProjectInputSchema, CreatePurchaseInputSchema,
  UpdatePurchaseStatusSchema, CreateCashMovementInputSchema, CreateTeamUserInputSchema, UpdateTeamUserInputSchema
} from '@erp/contracts';

describe('contratos de operaciones', () => {
  it('conserva valores predeterminados y permite cambios parciales de proyecto', () => {
    expect(CreateProjectInputSchema.parse({ name: ' Obra ' })).toMatchObject({ name: 'Obra', status: 'planned', budget: 0 });
    expect(UpdateProjectInputSchema.parse({ progress: 25 })).toEqual({ progress: 25 });
    expect(UpdateProjectInputSchema.safeParse({}).success).toBe(false);
  });

  it('valida referencias, cantidad y estados de compras', () => {
    const id = '0123456789abcdef01234567';
    const order = { supplierId: id, items: [{ productId: id, quantity: 1, unitCost: 10 }] };
    expect(CreatePurchaseInputSchema.safeParse(order).success).toBe(true);
    expect(CreatePurchaseInputSchema.safeParse({ ...order, supplierId: '123' }).success).toBe(false);
    expect(UpdatePurchaseStatusSchema.safeParse({ status: 'received' }).success).toBe(true);
    expect(UpdatePurchaseStatusSchema.safeParse({ status: 'paid' }).success).toBe(false);
  });

  it('valida fechas e importes de caja', () => {
    const cash = { type: 'income', category: 'Venta', concept: 'Cobro', amount: 2, occurredAt: '2026-01-01' };
    expect(CreateCashMovementInputSchema.parse(cash).occurredAt).toBeInstanceOf(Date);
    expect(CreateCashMovementInputSchema.safeParse({ ...cash, amount: 0 }).success).toBe(false);
  });

  it('normaliza el correo y acepta la suspensión de un usuario', () => {
    const user = { name: 'Equipo', email: ' Equipo@example.test ', password: 'solo-prueba', role: 'sales' };
    expect(CreateTeamUserInputSchema.parse(user).email).toBe('equipo@example.test');
    expect(UpdateTeamUserInputSchema.parse({ isActive: false })).toEqual({ isActive: false });
    expect(UpdateTeamUserInputSchema.safeParse({}).success).toBe(false);
  });
});
