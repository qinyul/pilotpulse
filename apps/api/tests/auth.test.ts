import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { UserRole } from '@prisma/client';

const { getUserMock, findUniqueMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  findUniqueMock: vi.fn(),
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
  },
}));

import { authenticate, requireRole } from '../src/middleware/auth';
import { errorHandler } from '../src/middleware/errorHandler';

function buildProtectedApp() {
  const app = express();
  app.get('/admin-only', authenticate, requireRole(UserRole.ADMIN), (req, res) => {
    res.status(200).json({ ok: true, user: req.user });
  });
  app.use(errorHandler);
  return app;
}

describe('Supabase Auth & RBAC middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
});
