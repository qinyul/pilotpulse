import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { PilotStatus, UserRole } from '@prisma/client';

const {
  getUserMock,
  findUniqueUserMock,
  findManyRolePermissionsMock,
  txPilotCreateMock,
  txAuditCreateMock,
  transactionMock,
} = vi.hoisted(() => {
  const txPilotCreateMock = vi.fn();
  const txAuditCreateMock = vi.fn();
  const txClient = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $executeRawUnsafe: vi.fn().mockResolvedValue(0),
    pilotRequest: {
      findMany: vi.fn().mockResolvedValue([]),
      create: txPilotCreateMock,
    },
    auditLog: {
      create: txAuditCreateMock,
    },
  };

  return {
    getUserMock: vi.fn(),
    findUniqueUserMock: vi.fn(),
    findManyRolePermissionsMock: vi.fn(),
    txPilotCreateMock,
    txAuditCreateMock,
    transactionMock: vi.fn(async (cb: (tx: typeof txClient) => Promise<unknown>) => cb(txClient)),
  };
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      getUser: getUserMock,
    },
  }),
}));

vi.mock('../src/lib/prisma', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/prisma')>();
  return {
    ...actual,
    prisma: {
      user: { findUnique: findUniqueUserMock },
      rolePermission: { findMany: findManyRolePermissionsMock },
      $transaction: transactionMock,
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    },
    withUserRls: async <T,>(_supabaseUserId: string, fn: (tx: unknown) => Promise<T>): Promise<T> =>
      transactionMock(async (tx) => fn(tx)) as Promise<T>,
  };
});

import { createApp } from '../src/app';
import {
  resetPilotEventPublisher,
  setPilotEventPublisher,
} from '../src/lib/events/pilotEvents';
import { clearPermissionCache } from '../src/middleware/auth';

const VALID_BODY = {
  title: 'Checkout Latency Optimization Pilot',
  duration_weeks: 4,
  budget_hours_cap: 80,
  budget_usd_cap: 12000,
  required_skills: ['TypeScript', 'Next.js', 'PostgreSQL'],
  target_start_date: '2026-12-20',
};

describe('PP-110: POST /api/pilots (DRAFT init, auth scoping & pilot.created event)', () => {
  const publishPilotCreatedMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    clearPermissionCache();
    publishPilotCreatedMock.mockResolvedValue(undefined);
    setPilotEventPublisher({ publishPilotCreated: publishPilotCreatedMock });
  });

  afterEach(() => {
    resetPilotEventPublisher();
  });

  it('creates a DRAFT pilot for CLIENT, ignores spoofed org/creator/status, logs audit, and emits pilot.created', async () => {
    const app = createApp();

    getUserMock.mockResolvedValueOnce({ data: { user: { id: 'sb-client-1' } }, error: null });
    findUniqueUserMock.mockResolvedValueOnce({
      id: 'client-user-1',
      email: 'client@acme.dev',
      role: UserRole.CLIENT,
      organizationId: 'org-acme',
    });
    findManyRolePermissionsMock.mockResolvedValueOnce([
      { permission: 'pilots.read' },
      { permission: 'pilots.create' },
    ]);
    txPilotCreateMock.mockResolvedValueOnce({
      id: 'pilot-new-1',
      organizationId: 'org-acme',
      createdById: 'client-user-1',
      title: VALID_BODY.title,
      status: PilotStatus.DRAFT,
      budgetHours: 80,
      durationWeeks: 4,
      budgetUsdCap: 12000,
      curationDeadlineAt: null,
    });
    txAuditCreateMock.mockResolvedValueOnce({ id: 'audit-1' });

    const res = await request(app)
      .post('/api/pilots')
      .set('Authorization', 'Bearer client-token')
      .send({
        ...VALID_BODY,
        // Attempt to spoof ownership, tenant, and bypass DRAFT
        organizationId: 'org-victim',
        createdById: 'other-user',
        status: 'CURATING',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe(PilotStatus.DRAFT);

    expect(txPilotCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: 'org-acme',
          createdById: 'client-user-1',
          status: PilotStatus.DRAFT,
          curationDeadlineAt: null,
          durationWeeks: 4,
          budgetHours: 80,
          budgetUsdCap: 12000,
        }),
      }),
    );

    expect(txAuditCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entityType: 'PilotRequest',
          entityId: 'pilot-new-1',
          action: 'PILOT_CREATED',
          actorId: 'client-user-1',
        }),
      }),
    );

    expect(publishPilotCreatedMock).toHaveBeenCalledTimes(1);
    expect(publishPilotCreatedMock).toHaveBeenCalledWith({
      pilotId: 'pilot-new-1',
      organizationId: 'org-acme',
      createdByUserId: 'client-user-1',
      title: VALID_BODY.title,
      status: 'DRAFT',
      durationWeeks: 4,
      budgetHoursCap: 80,
      budgetUsdCap: 12000,
      requiredSkills: ['TypeScript', 'Next.js', 'PostgreSQL'],
      targetStartDate: '2026-12-20',
    });
  });

  it('returns 400 VALIDATION_ERROR for invalid payloads and does NOT emit pilot.created', async () => {
    const app = createApp();

    const invalidPayloads = [
      { ...VALID_BODY, title: 'abc' },
      { ...VALID_BODY, duration_weeks: 9 },
      { ...VALID_BODY, budget_hours_cap: 0 },
      { ...VALID_BODY, required_skills: [] },
      { ...VALID_BODY, target_start_date: '2026-02-30' },
    ];

    for (const invalidBody of invalidPayloads) {
      getUserMock.mockResolvedValueOnce({ data: { user: { id: 'sb-client-1' } }, error: null });
      findUniqueUserMock.mockResolvedValueOnce({
        id: 'client-user-1',
        email: 'client@acme.dev',
        role: UserRole.CLIENT,
        organizationId: 'org-acme',
      });
      findManyRolePermissionsMock.mockResolvedValueOnce([{ permission: 'pilots.create' }]);

      const res = await request(app)
        .post('/api/pilots')
        .set('Authorization', 'Bearer client-token')
        .send(invalidBody);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(txPilotCreateMock).not.toHaveBeenCalled();
    expect(publishPilotCreatedMock).not.toHaveBeenCalled();
  });

  it('enforces auth guards: 401 unauthenticated, 403 TALENT, 400 MISSING_ORGANIZATION', async () => {
    const app = createApp();

    // 401 unauthenticated
    const unauthRes = await request(app).post('/api/pilots').send(VALID_BODY);
    expect(unauthRes.status).toBe(401);

    // 403 TALENT
    getUserMock.mockResolvedValueOnce({ data: { user: { id: 'sb-talent-1' } }, error: null });
    findUniqueUserMock.mockResolvedValueOnce({
      id: 'talent-1',
      email: 'talent@pilotpulse.dev',
      role: UserRole.TALENT,
      organizationId: null,
    });
    findManyRolePermissionsMock.mockResolvedValueOnce([{ permission: 'pilots.read' }]);

    const talentRes = await request(app)
      .post('/api/pilots')
      .set('Authorization', 'Bearer talent-token')
      .send(VALID_BODY);
    expect(talentRes.status).toBe(403);

    // 400 MISSING_ORGANIZATION (e.g., ADMIN without organizationId)
    getUserMock.mockResolvedValueOnce({ data: { user: { id: 'sb-admin-1' } }, error: null });
    findUniqueUserMock.mockResolvedValueOnce({
      id: 'admin-1',
      email: 'admin@pilotpulse.dev',
      role: UserRole.ADMIN,
      organizationId: null,
    });
    findManyRolePermissionsMock.mockResolvedValueOnce([{ permission: 'system.admin_all' }]);

    const noOrgRes = await request(app)
      .post('/api/pilots')
      .set('Authorization', 'Bearer admin-token')
      .send(VALID_BODY);
    expect(noOrgRes.status).toBe(400);
    expect(noOrgRes.body.error.code).toBe('MISSING_ORGANIZATION');

    expect(publishPilotCreatedMock).not.toHaveBeenCalled();
  });

  it('does NOT emit pilot.created if the DB transaction fails or rolls back', async () => {
    const app = createApp();

    getUserMock.mockResolvedValueOnce({ data: { user: { id: 'sb-client-1' } }, error: null });
    findUniqueUserMock.mockResolvedValueOnce({
      id: 'client-user-1',
      email: 'client@acme.dev',
      role: UserRole.CLIENT,
      organizationId: 'org-acme',
    });
    findManyRolePermissionsMock.mockResolvedValueOnce([{ permission: 'pilots.create' }]);
    txPilotCreateMock.mockRejectedValueOnce(new Error('DB write failed'));

    const res = await request(app)
      .post('/api/pilots')
      .set('Authorization', 'Bearer client-token')
      .send(VALID_BODY);

    expect(res.status).toBe(500);
    expect(publishPilotCreatedMock).not.toHaveBeenCalled();
  });
});
