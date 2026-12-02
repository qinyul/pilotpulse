import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { UserRole } from '@prisma/client';
import { authenticate, requireRole, signAccessToken } from '../src/middleware/auth';
import { errorHandler } from '../src/middleware/errorHandler';

function buildProtectedApp() {
  const app = express();
  app.get('/admin-only', authenticate, requireRole(UserRole.ADMIN), (req, res) => {
    res.status(200).json({ ok: true, user: req.user });
  });
  app.use(errorHandler);
  return app;
}

describe('Auth & RBAC middleware', () => {
  it('rejects requests without a Bearer token with 401', async () => {
    const app = buildProtectedApp();
    const res = await request(app).get('/admin-only');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects authenticated users lacking the required role with 403', async () => {
    const app = buildProtectedApp();
    const clientToken = signAccessToken({
      sub: 'user-1',
      email: 'client@acme.dev',
      role: UserRole.CLIENT,
      organizationId: 'org-1',
    });

    const res = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${clientToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('allows authenticated users with the required role', async () => {
    const app = buildProtectedApp();
    const adminToken = signAccessToken({
      sub: 'admin-1',
      email: 'admin@pilotpulse.dev',
      role: UserRole.ADMIN,
      organizationId: null,
    });

    const res = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.user.role).toBe(UserRole.ADMIN);
  });
});
