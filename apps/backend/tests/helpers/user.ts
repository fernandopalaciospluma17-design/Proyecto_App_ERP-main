import { UserModel } from '../../src/modules/auth/user.model.js';

export async function createTestUser(tenantId: string, role: string) {
  const user = await UserModel.create({
    tenantId, roles: [role], email: role + '-' + tenantId + '@example.test',
    name: role, passwordHash: 'sin-login', emailVerifiedAt: new Date()
  });
  return String(user._id);
}
