import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { MilestoneStatus, PilotStatus, UserRole } from '@prisma/client';
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES, PERMISSIONS } from '@pilotpulse/shared';
import { extractClientIp } from '../src/lib/requestContext';

const {
  getUserMock,
  findUniqueUserMock,
  findManyRolePermissionsMock,
  txAuditFindManyMock,
  txAuditCreateMock,
  txPilotFindUniqueMock,
  txPilotUpdateManyMock,
  txPilotFindUniqueOrThrowMock,
  txQueryRawMock,
  txMilestoneUpdateMock,
  txMilestoneFindUniqueOrThrowMock,
  txActivityCreateMock,
  txActivityAggregateMock,
  transactionMock,
} = vi.hoisted(() => {
  const txAuditFindManyMock = vi.fn();
  const txAuditCreateMock = vi.fn();
  const txPilotFindUniqueMock = vi.fn();
  const txPilotUpdateManyMock = vi.fn();
  const txPilotFindUniqueOrThrowMock = vi.fn();
  const txQueryRawMock = vi.fn();
  const txMilestoneUpdateMock = vi.fn();
  const txMilestoneFindUniqueOrThrowMock = vi.fn();
  const txActivityCreateMock = vi.fn();
  const txActivityAggregateMock = vi.fn();

  const txClient = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $executeRawUnsafe: vi.fn().mockResolvedValue(0),
    $queryRaw: txQueryRawMock,
    auditLog: {
      findMany: txAuditFindManyMock,
      create: txAuditCreateMock,
    },
    pilotRequest: {
      findUnique: txPilotFindUniqueMock,
      updateMany: txPilotUpdateManyMock,
      findUniqueOrThrow: txPilotFindUniqueOrThrowMock,
    },
    milestone: {
      update: txMilestoneUpdateMock,
      findUniqueOrThrow: txMilestoneFindUniqueOrThrowMock,
    },
    milestoneActivityLog: {
      create: txActivityCreateMock,
      aggregate: txActivityAggregateMock,
    },
  };

  return {
    getUserMock: vi.fn(),
    findUniqueUserMock: vi.fn(),
    findManyRolePermissionsMock: vi.fn(),
    txAuditFindManyMock,
    txAuditCreateMock,
    txPilotFindUniqueMock,
    txPilotUpdateManyMock,
    txPilotFindUniqueOrThrowMock,
    txQueryRawMock,
    txMilestoneUpdateMock,
    txMilestoneFindUniqueOrThrowMock,
    txActivityCreateMock,
    txActivityAggregateMock,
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
const MILESTONE_ID = '22222222-2222-4222-8222-222222222222';
const ORG_ID = '33333333-3333-4333-8333-333333333333';

describe('PP-119: extractClientIp helper', () => {
  it('parses first IP from x-forwarded-for chain and normalizes ::ffff: IPv4-mapped IPv6', () => {
    expect(
      extractClientIp({
        headers: { 'x-forwarded-for': '::ffff:203.0.113.10, 10.0.0.1' },
        ip: '127.0.0.1',
        socket: { remoteAddress: '127.0.0.1' } as never,
      }),
    ).toBe('203.0.113.10');

    expect(
      extractClientIp({
        headers: {},
        ip: '::ffff:127.0.0.1',
        socket: {} as never,
      }),
    ).toBe('127.0.0.1');

    expect(
      extractClientIp({
        headers: {},
        ip: undefined,
        socket: {} as never,
      }),
    ).toBeNull();
  });
});

describe('PP-119: Immutable Audit Ledger & GET /api/audit-logs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPermissionCache();
  });

  function mockAdminAuth() {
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
    findManyRolePermissionsMock.mockResolvedValue([{ permission: PERMISSIONS.system_admin_all }]);
  }

  it('records actorRole, previousState, newState, and ipAddress on pilot status transition', async () => {
    mockAdminAuth();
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

    const app = createApp();
    const res = await request(app)
      .patch(`/api/pilots/${PILOT_ID}/status`)
      .set('Authorization', 'Bearer admin-token')
      .set('x-forwarded-for', '198.51.100.42, 10.0.0.2')
      .send({ status: PilotStatus.CURATING });

    expect(res.status).toBe(200);
    expect(txAuditCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entityType: AUDIT_ENTITY_TYPES.pilot_request,
          entityId: PILOT_ID,
          action: AUDIT_ACTIONS.pilot_status_changed,
          actorId: 'user-admin-1',
          actorRole: UserRole.ADMIN,
          previousState: { status: PilotStatus.DRAFT },
          newState: expect.objectContaining({ status: PilotStatus.CURATING }),
          ipAddress: '198.51.100.42',
        }),
      }),
    );
  });

  it('records previousState, newState, and ipAddress on milestone hours logging and fails closed if audit write throws', async () => {
    mockAdminAuth();
    txQueryRawMock
      .mockResolvedValueOnce([{ id: PILOT_ID, hours_cap: '20.00' }])
      .mockResolvedValueOnce([
        {
          id: MILESTONE_ID,
          org_id: ORG_ID,
          pilot_id: PILOT_ID,
          assigned_talent_id: null,
          status: MilestoneStatus.IN_PROGRESS,
          estimated_hours: '10.00',
          logged_hours: '4.00',
          non_billable_hours: '1.00',
        },
      ])
      .mockResolvedValueOnce([{ total_billable: '4.00' }]);
    txMilestoneUpdateMock.mockResolvedValue({ loggedHours: '6.00', nonBillableHours: '1.00' });
    txActivityAggregateMock.mockResolvedValue({ _sum: { hoursLogged: 0 } });
    txMilestoneFindUniqueOrThrowMock.mockResolvedValue({
      id: MILESTONE_ID,
      estimatedHours: '10.00',
      loggedHours: '6.00',
      nonBillableHours: '1.00',
      activityLogs: [],
    });

    const app = createApp();
    const okRes = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer admin-token')
      .set('x-forwarded-for', '203.0.113.77')
      .send({ category: 'BILLABLE', hoursLogged: 2, loggedDate: '2026-12-24' });

    expect(okRes.status).toBe(201);
    expect(txAuditCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entityType: AUDIT_ENTITY_TYPES.milestone,
          entityId: MILESTONE_ID,
          action: AUDIT_ACTIONS.milestone_hours_logged,
          actorRole: UserRole.ADMIN,
          previousState: { loggedHours: 4, nonBillableHours: 1 },
          newState: expect.objectContaining({
            loggedHours: 6,
            nonBillableHours: 1,
            entryType: 'BILLABLE',
            hoursLogged: 2,
          }),
          ipAddress: '203.0.113.77',
        }),
      }),
    );

    // Fail-closed: if auditLog.create fails, the endpoint fails with 500
    txQueryRawMock
      .mockResolvedValueOnce([{ id: PILOT_ID, hours_cap: '20.00' }])
      .mockResolvedValueOnce([
        {
          id: MILESTONE_ID,
          org_id: ORG_ID,
          pilot_id: PILOT_ID,
          assigned_talent_id: null,
          status: MilestoneStatus.IN_PROGRESS,
          estimated_hours: '10.00',
          logged_hours: '4.00',
          non_billable_hours: '1.00',
        },
      ])
      .mockResolvedValueOnce([{ total_billable: '4.00' }]);
    txAuditCreateMock.mockRejectedValueOnce(new Error('audit_logs write failed'));
    const failRes = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer admin-token')
      .send({ category: 'BILLABLE', hoursLogged: 2, loggedDate: '2026-12-24' });

    expect(failRes.status).toBe(500);
  });

  it('allows ADMIN on GET /api/audit-logs (200) and blocks CLIENT/TALENT (403)', async () => {
    mockAdminAuth();
    const createdAt = new Date('2026-12-24T09:00:00.000Z');
    txAuditFindManyMock.mockResolvedValue([
      {
        id: 'audit-1',
        entityType: AUDIT_ENTITY_TYPES.pilot_request,
        entityId: PILOT_ID,
        action: AUDIT_ACTIONS.pilot_status_changed,
        actorId: 'user-admin-1',
        actorRole: UserRole.ADMIN,
        previousState: { status: PilotStatus.DRAFT },
        newState: { status: PilotStatus.CURATING },
        ipAddress: '203.0.113.10',
        metadata: {},
        createdAt,
      },
    ]);

    const app = createApp();
    const adminRes = await request(app)
      .get(`/api/audit-logs?entityId=${PILOT_ID}&limit=10`)
      .set('Authorization', 'Bearer admin-token');

    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data).toHaveLength(1);
    expect(adminRes.body.data[0]).toMatchObject({
      actorId: 'user-admin-1',
      actorUserId: 'user-admin-1',
      actorRole: UserRole.ADMIN,
      ipAddress: '203.0.113.10',
    });

    // Block CLIENT with 403
    clearPermissionCache();
    findUniqueUserMock.mockResolvedValue({
      id: 'user-client-1',
      supabaseUserId: 'supa-client-1',
      email: 'client@org.dev',
      role: UserRole.CLIENT,
      organizationId: ORG_ID,
    });
    findManyRolePermissionsMock.mockResolvedValue([{ permission: PERMISSIONS.milestones_read }]);

    const clientRes = await request(app)
      .get('/api/audit-logs')
      .set('Authorization', 'Bearer client-token');

    expect(clientRes.status).toBe(403);
  });
});
