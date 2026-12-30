import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { MilestoneActivityEntryType, MilestoneStatus, UserRole } from '@prisma/client';
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  BUDGET_CAP_WARNING_LEVELS,
  PERMISSIONS,
  calculateBudgetCapSummary,
  logMilestoneHoursSchema,
} from '@pilotpulse/shared';

const {
  getUserMock,
  findUniqueUserMock,
  findManyRolePermissionsMock,
  txQueryRawMock,
  txPilotFindUniqueMock,
  txMilestoneFindManyMock,
  txMilestoneUpdateMock,
  txMilestoneFindUniqueOrThrowMock,
  txTalentFindUniqueMock,
  txActivityCreateMock,
  txActivityAggregateMock,
  txActivityGroupByMock,
  txAuditCreateMock,
  transactionMock,
} = vi.hoisted(() => {
  const txQueryRawMock = vi.fn();
  const txPilotFindUniqueMock = vi.fn();
  const txMilestoneFindManyMock = vi.fn();
  const txMilestoneUpdateMock = vi.fn();
  const txMilestoneFindUniqueOrThrowMock = vi.fn();
  const txTalentFindUniqueMock = vi.fn();
  const txActivityCreateMock = vi.fn();
  const txActivityAggregateMock = vi.fn();
  const txActivityGroupByMock = vi.fn();
  const txAuditCreateMock = vi.fn();

  const txClient = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $executeRawUnsafe: vi.fn().mockResolvedValue(0),
    $queryRaw: txQueryRawMock,
    pilotRequest: {
      findUnique: txPilotFindUniqueMock,
    },
    milestone: {
      findMany: txMilestoneFindManyMock,
      update: txMilestoneUpdateMock,
      findUniqueOrThrow: txMilestoneFindUniqueOrThrowMock,
    },
    talentProfile: {
      findUnique: txTalentFindUniqueMock,
    },
    milestoneActivityLog: {
      create: txActivityCreateMock,
      aggregate: txActivityAggregateMock,
      groupBy: txActivityGroupByMock,
    },
    auditLog: {
      create: txAuditCreateMock,
    },
  };

  return {
    getUserMock: vi.fn(),
    findUniqueUserMock: vi.fn(),
    findManyRolePermissionsMock: vi.fn(),
    txQueryRawMock,
    txPilotFindUniqueMock,
    txMilestoneFindManyMock,
    txMilestoneUpdateMock,
    txMilestoneFindUniqueOrThrowMock,
    txTalentFindUniqueMock,
    txActivityCreateMock,
    txActivityAggregateMock,
    txActivityGroupByMock,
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

const MILESTONE_ID = '11111111-1111-4111-8111-111111111111';
const PILOT_ID = '22222222-2222-4222-8222-222222222222';
const ORG_ID = '33333333-3333-4333-8333-333333333333';
const TALENT_PROFILE_ID = '44444444-4444-4444-8444-444444444444';

describe('PP-118: Shared Hours Ledger Schema & Cap Calculator', () => {
  it('validates logMilestoneHoursSchema bounds, precision, and ISO date', () => {
    expect(() =>
      logMilestoneHoursSchema.parse({ hoursLogged: 0, loggedDate: '2026-12-22' }),
    ).toThrow();
    expect(() =>
      logMilestoneHoursSchema.parse({ hoursLogged: -1, loggedDate: '2026-12-22' }),
    ).toThrow();
    expect(() =>
      logMilestoneHoursSchema.parse({ hoursLogged: 24.5, loggedDate: '2026-12-22' }),
    ).toThrow();
    expect(() =>
      logMilestoneHoursSchema.parse({ hoursLogged: 1.234, loggedDate: '2026-12-22' }),
    ).toThrow();
    expect(() =>
      logMilestoneHoursSchema.parse({ hoursLogged: 2, loggedDate: '2026-02-30' }),
    ).toThrow();

    for (const validHours of [1.15, 2.3, 4.15, 8.2]) {
      expect(
        logMilestoneHoursSchema.parse({
          hoursLogged: validHours,
          loggedDate: '2026-12-22',
        }).hoursLogged,
      ).toBe(validHours);
    }

    expect(
      logMilestoneHoursSchema.parse({
        category: 'NON_BILLABLE',
        hoursLogged: 2.25,
        loggedDate: '2026-12-22',
        note: 'Rework on edge case',
      }),
    ).toEqual({
      category: 'NON_BILLABLE',
      hoursLogged: 2.25,
      loggedDate: '2026-12-22',
      note: 'Rework on edge case',
    });
  });

  it('computes exact warning thresholds and isolates nonBillableHours from cap warnings', () => {
    expect(
      calculateBudgetCapSummary({
        capHours: 10,
        billableHours: 7.99,
        nonBillableHours: 20,
        overCapPendingHours: 0,
      }),
    ).toMatchObject({
      utilizationPercent: 79.9,
      remainingBillableHours: 2.01,
      warningLevel: 'OK',
    });

    expect(
      calculateBudgetCapSummary({
        capHours: 10,
        billableHours: 8,
        nonBillableHours: 0,
        overCapPendingHours: 0,
      }).warningLevel,
    ).toBe('WARNING_80');

    expect(
      calculateBudgetCapSummary({
        capHours: 10,
        billableHours: 10,
        nonBillableHours: 5,
        overCapPendingHours: 0,
      }).warningLevel,
    ).toBe('CAP_REACHED');

    expect(
      calculateBudgetCapSummary({
        capHours: 10,
        billableHours: 10,
        nonBillableHours: 0,
        overCapPendingHours: 1.5,
      }).warningLevel,
    ).toBe('OVER_CAP');
  });
});

describe('PP-118: Hours Logging & Pilot Ledger Summary Endpoints', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPermissionCache();
  });

  function mockTalentAuth(talentProfileId = TALENT_PROFILE_ID) {
    getUserMock.mockResolvedValue({
      data: { user: { id: 'supa-talent-1', email: 'talent@pilotpulse.dev' } },
      error: null,
    });
    findUniqueUserMock.mockResolvedValue({
      id: 'user-talent-1',
      supabaseUserId: 'supa-talent-1',
      email: 'talent@pilotpulse.dev',
      role: UserRole.TALENT,
      organizationId: null,
    });
    findManyRolePermissionsMock.mockResolvedValue([
      { permission: PERMISSIONS.milestones_read },
      { permission: PERMISSIONS.milestones_update },
    ]);
    txTalentFindUniqueMock.mockResolvedValue({ id: talentProfileId });
  }

  function mockClientAuth() {
    getUserMock.mockResolvedValue({
      data: { user: { id: 'supa-client-1', email: 'client@org.dev' } },
      error: null,
    });
    findUniqueUserMock.mockResolvedValue({
      id: 'user-client-1',
      supabaseUserId: 'supa-client-1',
      email: 'client@org.dev',
      role: UserRole.CLIENT,
      organizationId: ORG_ID,
    });
    findManyRolePermissionsMock.mockResolvedValue([
      { permission: PERMISSIONS.milestones_read },
      { permission: PERMISSIONS.milestones_review },
    ]);
  }

  function mockLogHoursLocks(params: {
    pilotHoursCap: string | number;
    milestone: {
      id?: string;
      org_id?: string;
      pilot_id?: string;
      assigned_talent_id?: string | null;
      status: MilestoneStatus;
      estimated_hours: string;
      logged_hours: string;
      non_billable_hours?: string;
    };
    pilotTotalBillable?: string | number;
  }) {
    txQueryRawMock.mockReset();
    txQueryRawMock
      .mockResolvedValueOnce([{ id: PILOT_ID, hours_cap: String(params.pilotHoursCap) }])
      .mockResolvedValueOnce([
        {
          id: params.milestone.id ?? MILESTONE_ID,
          org_id: params.milestone.org_id ?? ORG_ID,
          pilot_id: params.milestone.pilot_id ?? PILOT_ID,
          assigned_talent_id:
            params.milestone.assigned_talent_id !== undefined
              ? params.milestone.assigned_talent_id
              : TALENT_PROFILE_ID,
          status: params.milestone.status,
          estimated_hours: params.milestone.estimated_hours,
          logged_hours: params.milestone.logged_hours,
          non_billable_hours: params.milestone.non_billable_hours ?? '0.00',
        },
      ])
      .mockResolvedValueOnce([
        { total_billable: String(params.pilotTotalBillable ?? params.milestone.logged_hours) },
      ]);
  }

  it('logs BILLABLE hours within cap, increments loggedHours, and returns capSummary (201)', async () => {
    mockTalentAuth();
    mockLogHoursLocks({
      pilotHoursCap: '20.00',
      milestone: {
        status: MilestoneStatus.IN_PROGRESS,
        estimated_hours: '10.00',
        logged_hours: '6.00',
      },
      pilotTotalBillable: '6.00',
    });
    txMilestoneUpdateMock.mockResolvedValue({ loggedHours: '8.00', nonBillableHours: '0.00' });
    txActivityAggregateMock.mockResolvedValue({ _sum: { hoursLogged: 0 } });
    txMilestoneFindUniqueOrThrowMock.mockResolvedValue({
      id: MILESTONE_ID,
      estimatedHours: '10.00',
      loggedHours: '8.00',
      nonBillableHours: '0.00',
      activityLogs: [],
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer talent-token')
      .send({ category: 'BILLABLE', hoursLogged: 2, loggedDate: '2026-12-22', note: 'API work' });

    expect(res.status).toBe(201);
    expect(res.body.data.entryType).toBe(MilestoneActivityEntryType.BILLABLE);
    expect(res.body.data.pilotCapHours).toBe(20);
    expect(res.body.data.remainingCapHours).toBe(12);
    expect(res.body.data.capSummary).toBeUndefined();
    expect(res.body.data.pilotCapSummary).toMatchObject({
      utilizationPercent: 40,
      remainingBillableHours: 12,
      warningLevel: BUDGET_CAP_WARNING_LEVELS.OK,
    });
    expect(res.body.data.milestoneEstimateSummary).toMatchObject({
      utilizationPercent: 80,
      warningLevel: BUDGET_CAP_WARNING_LEVELS.WARNING_80,
    });
    expect(txMilestoneUpdateMock).toHaveBeenCalledWith({
      where: { id: MILESTONE_ID },
      data: { loggedHours: { increment: 2 } },
      select: { loggedHours: true, nonBillableHours: true },
    });
    expect(txAuditCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entityType: AUDIT_ENTITY_TYPES.milestone,
          action: AUDIT_ACTIONS.milestone_hours_logged,
        }),
      }),
    );
  });

  it('logs NON_BILLABLE hours even at 100% cap without requiring a variance note', async () => {
    mockTalentAuth();
    mockLogHoursLocks({
      pilotHoursCap: '10.00',
      milestone: {
        status: MilestoneStatus.REVISION,
        estimated_hours: '10.00',
        logged_hours: '10.00',
      },
      pilotTotalBillable: '10.00',
    });
    txMilestoneUpdateMock.mockResolvedValue({ loggedHours: '8.00', nonBillableHours: '0.00' });
    txActivityAggregateMock.mockResolvedValue({ _sum: { hoursLogged: 0 } });
    txMilestoneFindUniqueOrThrowMock.mockResolvedValue({
      id: MILESTONE_ID,
      estimatedHours: '10.00',
      loggedHours: '10.00',
      nonBillableHours: '1.50',
      activityLogs: [],
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer talent-token')
      .send({ category: 'NON_BILLABLE', hoursLogged: 1.5, loggedDate: '2026-12-22' });

    expect(res.status).toBe(201);
    expect(res.body.data.entryType).toBe(MilestoneActivityEntryType.NON_BILLABLE);
    expect(res.body.data.pilotCapSummary.billableHours).toBe(10);
    expect(res.body.data.milestoneEstimateSummary.billableHours).toBe(10);
    expect(res.body.data.milestoneEstimateSummary.nonBillableHours).toBe(1.5);
    expect(txMilestoneUpdateMock).toHaveBeenCalledWith({
      where: { id: MILESTONE_ID },
      data: { nonBillableHours: { increment: 1.5 } },
      select: { loggedHours: true, nonBillableHours: true },
    });
  });

  it('rejects over-cap BILLABLE hours without 5+ char note (400 OVER_CAP_NOTE_REQUIRED)', async () => {
    mockTalentAuth();
    mockLogHoursLocks({
      pilotHoursCap: '10.00',
      milestone: {
        status: MilestoneStatus.IN_PROGRESS,
        estimated_hours: '10.00',
        logged_hours: '9.00',
      },
      pilotTotalBillable: '9.00',
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer talent-token')
      .send({ category: 'BILLABLE', hoursLogged: 2, loggedDate: '2026-12-22', note: 'abc' });

    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('OVER_CAP_NOTE_REQUIRED');
    expect(txMilestoneUpdateMock).not.toHaveBeenCalled();
    expect(txActivityCreateMock).not.toHaveBeenCalled();
  });

  it('classifies over-cap BILLABLE hours with valid note as OVER_CAP_PENDING without incrementing loggedHours', async () => {
    mockTalentAuth();
    mockLogHoursLocks({
      pilotHoursCap: '10.00',
      milestone: {
        status: MilestoneStatus.IN_PROGRESS,
        estimated_hours: '10.00',
        logged_hours: '9.00',
      },
      pilotTotalBillable: '9.00',
    });
    txActivityAggregateMock.mockResolvedValue({ _sum: { hoursLogged: 2 } });
    txMilestoneFindUniqueOrThrowMock.mockResolvedValue({
      id: MILESTONE_ID,
      estimatedHours: '10.00',
      loggedHours: '9.00',
      nonBillableHours: '0.00',
      activityLogs: [],
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer talent-token')
      .send({
        category: 'BILLABLE',
        hoursLogged: 2,
        loggedDate: '2026-12-22',
        note: 'Client requested extra OAuth provider support',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.entryType).toBe(MilestoneActivityEntryType.OVER_CAP_PENDING);
    expect(res.body.data.milestoneEstimateSummary.warningLevel).toBe(
      BUDGET_CAP_WARNING_LEVELS.OVER_CAP,
    );
    expect(txMilestoneUpdateMock).not.toHaveBeenCalled();
    expect(txActivityCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entryType: MilestoneActivityEntryType.OVER_CAP_PENDING,
          hoursLogged: 2,
        }),
      }),
    );
  });

  it('rejects hour logging on APPROVED milestones (409 MILESTONE_LOCKED_FOR_HOURS)', async () => {
    mockTalentAuth();
    mockLogHoursLocks({
      pilotHoursCap: '20.00',
      milestone: {
        status: MilestoneStatus.APPROVED,
        estimated_hours: '10.00',
        logged_hours: '5.00',
      },
      pilotTotalBillable: '5.00',
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer talent-token')
      .send({ category: 'BILLABLE', hoursLogged: 1, loggedDate: '2026-12-22' });

    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe('MILESTONE_LOCKED_FOR_HOURS');
  });

  it('blocks CLIENT and unassigned TALENT from logging hours (403)', async () => {
    mockClientAuth();
    const app = createApp();
    const clientRes = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer client-token')
      .send({ category: 'BILLABLE', hoursLogged: 1, loggedDate: '2026-12-22' });

    expect(clientRes.status).toBe(403);

    clearPermissionCache();
    mockTalentAuth('99999999-9999-4999-8999-999999999999');
    mockLogHoursLocks({
      pilotHoursCap: '20.00',
      milestone: {
        status: MilestoneStatus.IN_PROGRESS,
        estimated_hours: '10.00',
        logged_hours: '2.00',
      },
      pilotTotalBillable: '2.00',
    });

    const unassignedRes = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer talent-token')
      .send({ category: 'BILLABLE', hoursLogged: 1, loggedDate: '2026-12-22' });

    expect(unassignedRes.status).toBe(403);
    expect(unassignedRes.body.error?.code).toBe('FORBIDDEN');
  });

  it('returns accurate pilot-level and per-milestone ledger summary on GET /api/pilots/:id/hours-summary', async () => {
    mockClientAuth();
    txPilotFindUniqueMock.mockResolvedValue({ id: PILOT_ID, budgetHours: 20 });
    txMilestoneFindManyMock.mockResolvedValue([
      {
        id: MILESTONE_ID,
        title: 'Milestone 1',
        status: MilestoneStatus.IN_PROGRESS,
        estimatedHours: '10.00',
        loggedHours: '8.00',
        nonBillableHours: '1.50',
      },
    ]);
    // Milestone 1 has 8h billable out of 10h estimated; a 3h entry exceeded the 10h cap (8 + 3 = 11 > 10)
    txActivityGroupByMock.mockResolvedValue([
      { milestoneId: MILESTONE_ID, _sum: { hoursLogged: 3 } },
    ]);

    const app = createApp();
    const res = await request(app)
      .get(`/api/pilots/${PILOT_ID}/hours-summary`)
      .set('Authorization', 'Bearer client-token');

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      pilotId: PILOT_ID,
      capHours: 20,
      totalBillableHours: 8,
      totalNonBillableHours: 1.5,
      totalOverCapPendingHours: 3,
      remainingBillableHours: 12,
      utilizationPercent: 40,
      warningLevel: 'OK',
      hasPendingOverCap: true,
      pendingOverCapMilestoneCount: 1,
    });
    expect(res.body.data.milestones).toHaveLength(1);
    expect(res.body.data.milestones[0]).toMatchObject({
      milestoneId: MILESTONE_ID,
      billableHours: 8,
      nonBillableHours: 1.5,
      overCapPendingHours: 3,
      warningLevel: 'OVER_CAP',
    });
  });

  it('derives billable-only pilot totals strictly from child milestones and isolates NON_BILLABLE hours', async () => {
    mockClientAuth();
    const MILESTONE_2_ID = '55555555-5555-4555-8555-555555555555';
    txPilotFindUniqueMock.mockResolvedValue({ id: PILOT_ID, budgetHours: 20 });

    const baseMilestones = [
      {
        id: MILESTONE_ID,
        title: 'Milestone 1',
        status: MilestoneStatus.IN_PROGRESS,
        estimatedHours: '10.00',
        loggedHours: '6.50',
        nonBillableHours: '1.00',
      },
      {
        id: MILESTONE_2_ID,
        title: 'Milestone 2',
        status: MilestoneStatus.REVISION,
        estimatedHours: '10.00',
        loggedHours: '5.50',
        nonBillableHours: '2.00',
      },
    ];

    txMilestoneFindManyMock.mockResolvedValueOnce(baseMilestones);
    txActivityGroupByMock.mockResolvedValueOnce([
      { milestoneId: MILESTONE_2_ID, _sum: { hoursLogged: 5 } },
    ]);

    const app = createApp();
    const beforeRes = await request(app)
      .get(`/api/pilots/${PILOT_ID}/hours-summary`)
      .set('Authorization', 'Bearer client-token');

    expect(beforeRes.status).toBe(200);
    const before = beforeRes.body.data;
    const summedBillable = before.milestones.reduce(
      (sum: number, m: { billableHours: number }) => sum + m.billableHours,
      0,
    );
    expect(before.totalBillableHours).toBe(summedBillable);
    expect(before.totalBillableHours).toBe(12);
    expect(before.totalNonBillableHours).toBe(3);

    // Simulate +10h NON_BILLABLE logged on Milestone 2 — billable metrics & warningLevel must stay identical
    txMilestoneFindManyMock.mockResolvedValueOnce([
      baseMilestones[0],
      { ...baseMilestones[1], nonBillableHours: '12.00' },
    ]);
    txActivityGroupByMock.mockResolvedValueOnce([
      { milestoneId: MILESTONE_2_ID, _sum: { hoursLogged: 5 } },
    ]);

    const afterRes = await request(app)
      .get(`/api/pilots/${PILOT_ID}/hours-summary`)
      .set('Authorization', 'Bearer client-token');

    expect(afterRes.status).toBe(200);
    const after = afterRes.body.data;
    expect(after.totalNonBillableHours).toBe(13);
    expect(after.milestones[1].nonBillableHours).toBe(12);
    expect(after.totalBillableHours).toBe(before.totalBillableHours);
    expect(after.remainingBillableHours).toBe(before.remainingBillableHours);
    expect(after.utilizationPercent).toBe(before.utilizationPercent);
    expect(after.warningLevel).toBe(before.warningLevel);
    expect(after.warningLevel).toBe('OK');
  });

  it('allows ADMIN to log hours without requiring a talentProfile ownership match and handles exact-cap floats (0.1 + 0.2 === 0.3)', async () => {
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

    mockLogHoursLocks({
      pilotHoursCap: '0.30',
      milestone: {
        status: MilestoneStatus.IN_PROGRESS,
        estimated_hours: '0.30',
        logged_hours: '0.10',
      },
      pilotTotalBillable: '0.10',
    });
    txMilestoneUpdateMock.mockResolvedValue({ loggedHours: '8.00', nonBillableHours: '0.00' });
    txActivityAggregateMock.mockResolvedValue({ _sum: { hoursLogged: 0 } });
    txMilestoneFindUniqueOrThrowMock.mockResolvedValue({
      id: MILESTONE_ID,
      estimatedHours: '0.30',
      loggedHours: '0.30',
      nonBillableHours: '0.00',
      activityLogs: [],
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer admin-token')
      .send({ category: 'BILLABLE', hoursLogged: 0.2, loggedDate: '2026-12-22' });

    expect(res.status).toBe(201);
    expect(res.body.data.entryType).toBe(MilestoneActivityEntryType.BILLABLE);
    expect(res.body.data.pilotCapSummary.warningLevel).toBe(
      BUDGET_CAP_WARNING_LEVELS.CAP_REACHED,
    );
    expect(res.body.data.milestoneEstimateSummary.warningLevel).toBe(
      BUDGET_CAP_WARNING_LEVELS.CAP_REACHED,
    );
    expect(txTalentFindUniqueMock).not.toHaveBeenCalled();
  });

  it('logs BILLABLE hours even when exceeding milestone.estimated_hours as long as pilot.hours_cap has remaining capacity', async () => {
    mockTalentAuth();
    mockLogHoursLocks({
      pilotHoursCap: '20.00',
      milestone: {
        status: MilestoneStatus.IN_PROGRESS,
        estimated_hours: '5.00',
        logged_hours: '4.00',
      },
      pilotTotalBillable: '10.00',
    });
    txMilestoneUpdateMock.mockResolvedValue({ loggedHours: '7.00', nonBillableHours: '0.00' });
    txActivityAggregateMock.mockResolvedValue({ _sum: { hoursLogged: 0 } });
    txMilestoneFindUniqueOrThrowMock.mockResolvedValue({
      id: MILESTONE_ID,
      estimatedHours: '5.00',
      loggedHours: '7.00',
      nonBillableHours: '0.00',
      activityLogs: [],
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer talent-token')
      .send({ category: 'BILLABLE', hoursLogged: 3, loggedDate: '2026-12-28' });

    expect(res.status).toBe(201);
    expect(res.body.data.entryType).toBe(MilestoneActivityEntryType.BILLABLE);
    expect(txMilestoneUpdateMock).toHaveBeenCalledWith({
      where: { id: MILESTONE_ID },
      data: { loggedHours: { increment: 3 } },
      select: { loggedHours: true, nonBillableHours: true },
    });
  });

  it('triggers pilot-level WARNING_80 at 16h/20h and CAP_REACHED at 20h/20h with remainingCapHours === 0', async () => {
    mockTalentAuth();
    mockLogHoursLocks({
      pilotHoursCap: '20.00',
      milestone: {
        status: MilestoneStatus.IN_PROGRESS,
        estimated_hours: '20.00',
        logged_hours: '14.00',
      },
      pilotTotalBillable: '14.00',
    });
    txMilestoneUpdateMock.mockResolvedValue({ loggedHours: '16.00', nonBillableHours: '0.00' });
    txActivityAggregateMock.mockResolvedValue({ _sum: { hoursLogged: 0 } });
    txMilestoneFindUniqueOrThrowMock.mockResolvedValue({
      id: MILESTONE_ID,
      estimatedHours: '20.00',
      loggedHours: '16.00',
      nonBillableHours: '0.00',
      activityLogs: [],
    });

    const app = createApp();
    const res80 = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer talent-token')
      .send({ category: 'BILLABLE', hoursLogged: 2, loggedDate: '2026-12-29' });

    expect(res80.status).toBe(201);
    expect(res80.body.data.pilotCapSummary.warningLevel).toBe(
      BUDGET_CAP_WARNING_LEVELS.WARNING_80,
    );
    expect(res80.body.data.milestoneEstimateSummary.warningLevel).toBe(
      BUDGET_CAP_WARNING_LEVELS.WARNING_80,
    );
    expect(res80.body.data.remainingCapHours).toBe(4);

    // Now hit 20h / 20h (100%)
    mockLogHoursLocks({
      pilotHoursCap: '20.00',
      milestone: {
        status: MilestoneStatus.IN_PROGRESS,
        estimated_hours: '20.00',
        logged_hours: '16.00',
      },
      pilotTotalBillable: '16.00',
    });
    txMilestoneUpdateMock.mockResolvedValue({ loggedHours: '20.00', nonBillableHours: '0.00' });
    txMilestoneFindUniqueOrThrowMock.mockResolvedValue({
      id: MILESTONE_ID,
      estimatedHours: '20.00',
      loggedHours: '20.00',
      nonBillableHours: '0.00',
      activityLogs: [],
    });

    const res100 = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer talent-token')
      .send({ category: 'BILLABLE', hoursLogged: 4, loggedDate: '2026-12-29' });

    expect(res100.status).toBe(201);
    expect(res100.body.data.pilotCapSummary.warningLevel).toBe(
      BUDGET_CAP_WARNING_LEVELS.CAP_REACHED,
    );
    expect(res100.body.data.milestoneEstimateSummary.warningLevel).toBe(
      BUDGET_CAP_WARNING_LEVELS.CAP_REACHED,
    );
    expect(res100.body.data.remainingCapHours).toBe(0);
  });

  it('decouples pilot WARNING_80 from milestone estimate pacing when sibling milestones push pilot burn to 80%', async () => {
    const siblingLoggedHours = 10;
    const milestoneLoggedHours = 4;
    const pilotTotalBillable = siblingLoggedHours + milestoneLoggedHours;

    mockTalentAuth();
    mockLogHoursLocks({
      pilotHoursCap: '20.00',
      milestone: {
        status: MilestoneStatus.IN_PROGRESS,
        estimated_hours: '10.00',
        logged_hours: milestoneLoggedHours.toFixed(2),
      },
      pilotTotalBillable: pilotTotalBillable.toFixed(2),
    });
    txMilestoneUpdateMock.mockResolvedValue({ loggedHours: '6.00', nonBillableHours: '0.00' });
    txActivityAggregateMock.mockResolvedValue({ _sum: { hoursLogged: 0 } });
    txMilestoneFindUniqueOrThrowMock.mockResolvedValue({
      id: MILESTONE_ID,
      estimatedHours: '10.00',
      loggedHours: '6.00',
      nonBillableHours: '0.00',
      activityLogs: [],
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/hours`)
      .set('Authorization', 'Bearer talent-token')
      .send({ category: 'BILLABLE', hoursLogged: 2, loggedDate: '2026-12-29' });

    expect(res.status).toBe(201);
    expect(res.body.data.pilotCapSummary.warningLevel).toBe(
      BUDGET_CAP_WARNING_LEVELS.WARNING_80,
    );
    expect(res.body.data.milestoneEstimateSummary.warningLevel).toBe(
      BUDGET_CAP_WARNING_LEVELS.OK,
    );
    expect(res.body.data.remainingCapHours).toBe(4);
  });
});
