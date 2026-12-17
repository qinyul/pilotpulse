import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { PilotStatus, UserRole } from '@prisma/client';
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from '@pilotpulse/shared';

const {
  getUserMock,
  findUniqueUserMock,
  findManyRolePermissionsMock,
  txPilotFindUniqueMock,
  txPilotUpdateManyMock,
  txPilotFindUniqueOrThrowMock,
  txAuditCreateMock,
  transactionMock,
} = vi.hoisted(() => {
  const txPilotFindUniqueMock = vi.fn();
  const txPilotUpdateManyMock = vi.fn();
  const txPilotFindUniqueOrThrowMock = vi.fn();
  const txAuditCreateMock = vi.fn();

  const txClient = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $executeRawUnsafe: vi.fn().mockResolvedValue(0),
    pilotRequest: {
      findUnique: txPilotFindUniqueMock,
      updateMany: txPilotUpdateManyMock,
      findUniqueOrThrow: txPilotFindUniqueOrThrowMock,
    },
    auditLog: {
      create: txAuditCreateMock,
    },
  };

  return {
    getUserMock: vi.fn(),
    findUniqueUserMock: vi.fn(),
    findManyRolePermissionsMock: vi.fn(),
    txPilotFindUniqueMock,
    txPilotUpdateManyMock,
    txPilotFindUniqueOrThrowMock,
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
import { clearPermissionCache } from '../src/middleware/auth';

const PILOT_ID = '11111111-1111-4111-8111-111111111111';
const ORG_ID = '33333333-3333-4333-8333-333333333333';

describe('PP-116: PATCH /api/pilots/:id/status (Guards, SLA & Concurrency)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPermissionCache();

    getUserMock.mockResolvedValue({
      data: { user: { id: 'supa-admin-1', email: 'admin@pilotpulse.dev' } },
      error: null,
    });
    findUniqueUserMock.mockResolvedValue({
      id: 'user-admin-1',
      supabaseUserId: 'supa-admin-1',
      email: 'admin@pilotpulse.dev',
      role: UserRole.ADMIN,
      organizationId: null,
    });
    findManyRolePermissionsMock.mockResolvedValue([{ permission: 'system.admin_all' }]);
  });

  it('transitions DRAFT -> CURATING, sets curationDeadlineAt (+48h), and logs PILOT_STATUS_CHANGED', async () => {
    txPilotFindUniqueMock.mockResolvedValue({
      id: PILOT_ID,
      status: PilotStatus.DRAFT,
      organizationId: ORG_ID,
      curationDeadlineAt: null,
      _count: { assignments: 0 },
    });
    txPilotUpdateManyMock.mockResolvedValue({ count: 1 });
    txPilotFindUniqueOrThrowMock.mockResolvedValue({
      id: PILOT_ID,
      status: PilotStatus.CURATING,
      organizationId: ORG_ID,
    });

    const beforeMs = Date.now();
    const app = createApp();
    const res = await request(app)
      .patch(`/api/pilots/${PILOT_ID}/status`)
      .set('Authorization', 'Bearer valid-admin-token')
      .send({ status: PilotStatus.CURATING, reason: 'Client submitted brief' });
    const afterMs = Date.now();

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(PilotStatus.CURATING);

    const updateCall = txPilotUpdateManyMock.mock.calls[0]?.[0];
    expect(updateCall.where).toEqual({ id: PILOT_ID, status: PilotStatus.DRAFT });
    expect(updateCall.data.status).toBe(PilotStatus.CURATING);
    expect(updateCall.data.curationDeadlineAt).toBeInstanceOf(Date);

    const deadlineMs = (updateCall.data.curationDeadlineAt as Date).getTime();
    const fortyEightHoursMs = 48 * 60 * 60 * 1000;
    expect(deadlineMs).toBeGreaterThanOrEqual(beforeMs + fortyEightHoursMs);
    expect(deadlineMs).toBeLessThanOrEqual(afterMs + fortyEightHoursMs);

    expect(txAuditCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entityType: AUDIT_ENTITY_TYPES.pilot_request,
          entityId: PILOT_ID,
          action: AUDIT_ACTIONS.pilot_status_changed,
          actorId: 'user-admin-1',
          metadata: expect.objectContaining({
            previousStatus: PilotStatus.DRAFT,
            newStatus: PilotStatus.CURATING,
            actorRole: UserRole.ADMIN,
            reason: 'Client submitted brief',
          }),
        }),
      }),
    );
  });

  it('rejects CURATING -> ACTIVE_PILOT with 400 MISSING_TALENT_ASSIGNMENT when assignments count is 0', async () => {
    txPilotFindUniqueMock.mockResolvedValue({
      id: PILOT_ID,
      status: PilotStatus.CURATING,
      organizationId: ORG_ID,
      curationDeadlineAt: new Date(Date.now() + 3600_000),
      _count: { assignments: 0 },
    });

    const app = createApp();
    const res = await request(app)
      .patch(`/api/pilots/${PILOT_ID}/status`)
      .set('Authorization', 'Bearer valid-admin-token')
      .send({ status: PilotStatus.ACTIVE_PILOT });

    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('MISSING_TALENT_ASSIGNMENT');
    expect(txPilotUpdateManyMock).not.toHaveBeenCalled();
    expect(txAuditCreateMock).not.toHaveBeenCalled();
  });

  it('allows CURATING -> ACTIVE_PILOT with >= 1 assignment even when curationDeadlineAt is BREACHED (in the past)', async () => {
    txPilotFindUniqueMock.mockResolvedValue({
      id: PILOT_ID,
      status: PilotStatus.CURATING,
      organizationId: ORG_ID,
      curationDeadlineAt: new Date('2025-01-01T00:00:00.000Z'), // BREACHED
      _count: { assignments: 1 },
    });
    txPilotUpdateManyMock.mockResolvedValue({ count: 1 });
    txPilotFindUniqueOrThrowMock.mockResolvedValue({
      id: PILOT_ID,
      status: PilotStatus.ACTIVE_PILOT,
      organizationId: ORG_ID,
    });

    const app = createApp();
    const res = await request(app)
      .patch(`/api/pilots/${PILOT_ID}/status`)
      .set('Authorization', 'Bearer valid-admin-token')
      .send({ status: PilotStatus.ACTIVE_PILOT });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(PilotStatus.ACTIVE_PILOT);
    expect(txAuditCreateMock).toHaveBeenCalledTimes(1);
  });

  it('returns 409 CONCURRENT_STATUS_MODIFICATION when conditional updateMany matches 0 rows', async () => {
    txPilotFindUniqueMock.mockResolvedValue({
      id: PILOT_ID,
      status: PilotStatus.CURATING,
      organizationId: ORG_ID,
      curationDeadlineAt: new Date(Date.now() + 3600_000),
      _count: { assignments: 1 },
    });
    txPilotUpdateManyMock.mockResolvedValue({ count: 0 });

    const app = createApp();
    const res = await request(app)
      .patch(`/api/pilots/${PILOT_ID}/status`)
      .set('Authorization', 'Bearer valid-admin-token')
      .send({ status: PilotStatus.ACTIVE_PILOT });

    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe('CONCURRENT_STATUS_MODIFICATION');
    expect(txAuditCreateMock).not.toHaveBeenCalled();
  });

  it('blocks TALENT users with 403 Forbidden', async () => {
    findUniqueUserMock.mockResolvedValue({
      id: 'user-talent-1',
      supabaseUserId: 'supa-talent-1',
      email: 'talent@pilotpulse.dev',
      role: UserRole.TALENT,
      organizationId: null,
    });

    const app = createApp();
    const res = await request(app)
      .patch(`/api/pilots/${PILOT_ID}/status`)
      .set('Authorization', 'Bearer valid-talent-token')
      .send({ status: PilotStatus.CANCELLED });

    expect(res.status).toBe(403);
    expect(txPilotFindUniqueMock).not.toHaveBeenCalled();
  });

  it('blocks CLIENT from transitioning a pilot belonging to another organization with 403 FORBIDDEN', async () => {
    findUniqueUserMock.mockResolvedValue({
      id: 'user-client-a',
      supabaseUserId: 'supa-client-a',
      email: 'client-a@org-a.dev',
      role: UserRole.CLIENT,
      organizationId: 'org-a',
    });
    txPilotFindUniqueMock.mockResolvedValue({
      id: PILOT_ID,
      status: PilotStatus.DRAFT,
      organizationId: 'org-b',
      curationDeadlineAt: null,
      _count: { assignments: 0 },
    });

    const app = createApp();
    const res = await request(app)
      .patch(`/api/pilots/${PILOT_ID}/status`)
      .set('Authorization', 'Bearer valid-client-a-token')
      .send({ status: PilotStatus.CURATING });

    expect(res.status).toBe(403);
    expect(res.body.error?.code).toBe('FORBIDDEN');
    expect(txPilotUpdateManyMock).not.toHaveBeenCalled();
    expect(txAuditCreateMock).not.toHaveBeenCalled();
  });
});
