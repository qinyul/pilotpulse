import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { UserRole } from '@prisma/client';

const { getUserMock, findUniqueMock, findManyRolePermissionsMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  findUniqueMock: vi.fn(),
  findManyRolePermissionsMock: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      getUser: getUserMock,
    },
  }),
}));

vi.mock('../src/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: findUniqueMock,
    },
    rolePermission: {
      findMany: findManyRolePermissionsMock,
    },
  },
}));

import {
  authenticate,
  clearPermissionCache,
  requirePermission,
  requireRole,
} from '../src/middleware/auth';
import { errorHandler } from '../src/middleware/errorHandler';

function buildProtectedApp() {
  const app = express();
  app.get('/admin-only', authenticate, requireRole(UserRole.ADMIN), (req, res) => {
    res.status(200).json({ ok: true, user: req.user });
  });
  app.post('/pilots-create', authenticate, requirePermission('pilots.create'), (req, res) => {
    res.status(200).json({ ok: true, user: req.user });
  });
  app.use(errorHandler);
  return app;
}

describe('Supabase Auth & RBAC middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPermissionCache();
  });

  it('rejects requests without a Bearer token with 401', async () => {
    const app = buildProtectedApp();
    const res = await request(app).get('/admin-only');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects authenticated users lacking the required role with 403', async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: 'sb-client-1' } },
      error: null,
    });
    findUniqueMock.mockResolvedValue({
      id: 'user-1',
      email: 'client@acme.dev',
      role: UserRole.CLIENT,
      organizationId: 'org-1',
    });

    const app = buildProtectedApp();
    const res = await request(app)
      .get('/admin-only')
      .set('Authorization', 'Bearer valid-client-token');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('allows authenticated users with the required role', async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: 'sb-admin-1' } },
      error: null,
    });
    findUniqueMock.mockResolvedValue({
      id: 'admin-1',
      email: 'admin@pilotpulse.dev',
      role: UserRole.ADMIN,
      organizationId: null,
    });

    const app = buildProtectedApp();
    const res = await request(app)
      .get('/admin-only')
      .set('Authorization', 'Bearer valid-admin-token');

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.user).toMatchObject({
      sub: 'admin-1',
      supabaseUserId: 'sb-admin-1',
      role: UserRole.ADMIN,
    });
  });

  it('requirePermission allows granted permission and system.admin_all, and blocks missing permission with 403', async () => {
    const app = buildProtectedApp();

    // 1. CLIENT with pilots.create -> allowed
    getUserMock.mockResolvedValueOnce({ data: { user: { id: 'sb-client-1' } }, error: null });
    findUniqueMock.mockResolvedValueOnce({
      id: 'client-1',
      email: 'client@acme.dev',
      role: UserRole.CLIENT,
      organizationId: 'org-1',
    });
    findManyRolePermissionsMock.mockResolvedValueOnce([
      { permission: 'pilots.read' },
      { permission: 'pilots.create' },
    ]);

    const clientRes = await request(app)
      .post('/pilots-create')
      .set('Authorization', 'Bearer client-token');
    expect(clientRes.status).toBe(200);

    // 2. ADMIN with system.admin_all -> allowed via global override
    getUserMock.mockResolvedValueOnce({ data: { user: { id: 'sb-admin-1' } }, error: null });
    findUniqueMock.mockResolvedValueOnce({
      id: 'admin-1',
      email: 'admin@pilotpulse.dev',
      role: UserRole.ADMIN,
      organizationId: null,
    });
    findManyRolePermissionsMock.mockResolvedValueOnce([{ permission: 'system.admin_all' }]);

    const adminRes = await request(app)
      .post('/pilots-create')
      .set('Authorization', 'Bearer admin-token');
    expect(adminRes.status).toBe(200);

    // 3. TALENT without pilots.create -> 403 FORBIDDEN
    getUserMock.mockResolvedValueOnce({ data: { user: { id: 'sb-talent-1' } }, error: null });
    findUniqueMock.mockResolvedValueOnce({
      id: 'talent-1',
      email: 'talent1@pilotpulse.dev',
      role: UserRole.TALENT,
      organizationId: null,
    });
    findManyRolePermissionsMock.mockResolvedValueOnce([{ permission: 'pilots.read' }]);

    const talentRes = await request(app)
      .post('/pilots-create')
      .set('Authorization', 'Bearer talent-token');
    expect(talentRes.status).toBe(403);
    expect(talentRes.body.error.code).toBe('FORBIDDEN');
  });
});
