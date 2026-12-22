import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { MilestoneStatus, UserRole } from "@prisma/client";
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  PERMISSIONS,
  canTransitionMilestone,
  reviewMilestoneSchema,
  submitMilestoneSchema,
} from "@pilotpulse/shared";

const {
  getUserMock,
  findUniqueUserMock,
  findManyRolePermissionsMock,
  txMilestoneFindUniqueMock,
  txMilestoneUpdateManyMock,
  txMilestoneFindUniqueOrThrowMock,
  txTalentFindUniqueMock,
  txActivityCreateMock,
  txAuditCreateMock,
  transactionMock,
} = vi.hoisted(() => {
  const txMilestoneFindManyMock = vi.fn();
  const txMilestoneFindUniqueMock = vi.fn();
  const txMilestoneUpdateManyMock = vi.fn();
  const txMilestoneFindUniqueOrThrowMock = vi.fn();
  const txTalentFindUniqueMock = vi.fn();
  const txActivityCreateMock = vi.fn();
  const txAuditCreateMock = vi.fn();

  const txClient = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $executeRawUnsafe: vi.fn().mockResolvedValue(0),
    milestone: {
      findMany: txMilestoneFindManyMock,
      findUnique: txMilestoneFindUniqueMock,
      updateMany: txMilestoneUpdateManyMock,
      findUniqueOrThrow: txMilestoneFindUniqueOrThrowMock,
    },
    talentProfile: {
      findUnique: txTalentFindUniqueMock,
    },
    milestoneActivityLog: {
      create: txActivityCreateMock,
    },
    auditLog: {
      create: txAuditCreateMock,
    },
  };

  return {
    getUserMock: vi.fn(),
    findUniqueUserMock: vi.fn(),
    findManyRolePermissionsMock: vi.fn(),
    txMilestoneFindManyMock,
    txMilestoneFindUniqueMock,
    txMilestoneUpdateManyMock,
    txMilestoneFindUniqueOrThrowMock,
    txTalentFindUniqueMock,
    txActivityCreateMock,
    txAuditCreateMock,
    transactionMock: vi.fn(
      async (cb: (tx: typeof txClient) => Promise<unknown>) => cb(txClient),
    ),
  };
});

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getUser: getUserMock,
    },
  }),
}));

vi.mock("../src/lib/prisma", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/prisma")>();
  return {
    ...actual,
    prisma: {
      user: { findUnique: findUniqueUserMock },
      rolePermission: { findMany: findManyRolePermissionsMock },
      $transaction: transactionMock,
      $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
    },
    withUserRls: async <T>(
      _supabaseUserId: string,
      fn: (tx: unknown) => Promise<T>,
    ): Promise<T> => transactionMock(async (tx) => fn(tx)) as Promise<T>,
  };
});

import { createApp } from "../src/app";
import { clearPermissionCache } from "../src/middleware/auth";
import { attachLatestRevisionFeedback } from "../src/services/milestoneService";

const MILESTONE_ID = "11111111-1111-4111-8111-111111111111";
const PILOT_ID = "22222222-2222-4222-8222-222222222222";
const ORG_ID = "33333333-3333-4333-8333-333333333333";
const TALENT_PROFILE_ID = "44444444-4444-4444-8444-444444444444";

describe("PP-117: Shared Milestone FSM & Zod Validation", () => {
  it("enforces role-based FSM transitions", () => {
    expect(canTransitionMilestone("PENDING", "IN_PROGRESS", "TALENT")).toBe(
      true,
    );
    expect(canTransitionMilestone("IN_PROGRESS", "SUBMITTED", "TALENT")).toBe(
      true,
    );
    expect(canTransitionMilestone("REVISION", "SUBMITTED", "TALENT")).toBe(
      true,
    );
    expect(canTransitionMilestone("SUBMITTED", "APPROVED", "TALENT")).toBe(
      false,
    );
    expect(canTransitionMilestone("SUBMITTED", "APPROVED", "CLIENT")).toBe(
      true,
    );
    expect(canTransitionMilestone("SUBMITTED", "REVISION", "CLIENT")).toBe(
      true,
    );
    expect(canTransitionMilestone("PENDING", "APPROVED", "CLIENT")).toBe(false);
    expect(canTransitionMilestone("APPROVED", "IN_PROGRESS", "TALENT")).toBe(
      false,
    );
  });

  it("rejects non-http(s) deliverable URLs in submitMilestoneSchema", () => {
    expect(() =>
      submitMilestoneSchema.parse({ deliverableUrl: "javascript:alert(1)" }),
    ).toThrow();
    expect(
      submitMilestoneSchema.parse({
        deliverableUrl: "https://github.com/pilotpulse/repo/pull/10",
        note: "Ready for review",
      }),
    ).toEqual({
      deliverableUrl: "https://github.com/pilotpulse/repo/pull/10",
      note: "Ready for review",
    });
  });

  it("requires a trimmed non-empty note for REVISION in reviewMilestoneSchema", () => {
    expect(() =>
      reviewMilestoneSchema.parse({ decision: "REVISION", note: "   " }),
    ).toThrow();
    expect(() =>
      reviewMilestoneSchema.parse({ decision: "REVISION" }),
    ).toThrow();
    expect(
      reviewMilestoneSchema.parse({
        decision: "REVISION",
        note: "Please add unit tests",
      }),
    ).toEqual({
      decision: "REVISION",
      note: "Please add unit tests",
    });
    expect(reviewMilestoneSchema.parse({ decision: "APPROVED" })).toEqual({
      decision: "APPROVED",
      note: undefined,
    });
  });

  it("selects the newest REVISION note even when activityLogs are passed in ascending (ASC) order", () => {
    const result = attachLatestRevisionFeedback({
      id: MILESTONE_ID,
      orgId: ORG_ID,
      pilotId: PILOT_ID,
      assignedTalentId: TALENT_PROFILE_ID,
      title: "Milestone 1",
      description: null,
      deliverableUrl: null,
      dueDate: null,
      estimatedHours: 8,
      loggedHours: 0,
      status: MilestoneStatus.REVISION,
      completedAt: null,
      createdAt: new Date("2026-12-18T00:00:00.000Z"),
      updatedAt: new Date("2026-12-20T00:00:00.000Z"),
      activityLogs: [
        {
          id: "log-old",
          orgId: ORG_ID,
          pilotId: PILOT_ID,
          milestoneId: MILESTONE_ID,
          actorId: "user-client-1",
          hoursLogged: 0,
          note: "First older revision note",
          deliverableUrl: null,
          previousStatus: MilestoneStatus.SUBMITTED,
          newStatus: MilestoneStatus.REVISION,
          createdAt: new Date("2026-12-19T08:00:00.000Z"),
          actor: {
            id: "user-client-1",
            fullName: "Client Old",
            role: UserRole.CLIENT,
          },
        },
        {
          id: "log-new",
          orgId: ORG_ID,
          pilotId: PILOT_ID,
          milestoneId: MILESTONE_ID,
          actorId: "user-client-2",
          hoursLogged: 0,
          note: "Newest revision note from ASC list",
          deliverableUrl: null,
          previousStatus: MilestoneStatus.SUBMITTED,
          newStatus: MilestoneStatus.REVISION,
          createdAt: new Date("2026-12-20T12:00:00.000Z"),
          actor: {
            id: "user-client-2",
            fullName: "Client New",
            role: UserRole.CLIENT,
          },
        },
      ],
    } as unknown as Parameters<typeof attachLatestRevisionFeedback>[0]);

    expect(result.latestRevisionNote).toBe(
      "Newest revision note from ASC list",
    );
    expect(result.latestRevisionBy).toBe("Client New");
  });
});

describe("PP-117: Milestone Deliverable & Review API Endpoints", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPermissionCache();
  });

  function mockTalentAuth() {
    getUserMock.mockResolvedValue({
      data: { user: { id: "supa-talent-1", email: "talent@pilotpulse.dev" } },
      error: null,
    });
    findUniqueUserMock.mockResolvedValue({
      id: "user-talent-1",
      supabaseUserId: "supa-talent-1",
      email: "talent@pilotpulse.dev",
      role: UserRole.TALENT,
      organizationId: null,
    });
    findManyRolePermissionsMock.mockResolvedValue([
      { permission: PERMISSIONS.milestones_read },
      { permission: PERMISSIONS.milestones_update },
    ]);
    txTalentFindUniqueMock.mockResolvedValue({ id: TALENT_PROFILE_ID });
  }

  function mockClientAuth(orgId = ORG_ID) {
    getUserMock.mockResolvedValue({
      data: { user: { id: "supa-client-1", email: "client@org.dev" } },
      error: null,
    });
    findUniqueUserMock.mockResolvedValue({
      id: "user-client-1",
      supabaseUserId: "supa-client-1",
      email: "client@org.dev",
      role: UserRole.CLIENT,
      organizationId: orgId,
    });
    findManyRolePermissionsMock.mockResolvedValue([
      { permission: PERMISSIONS.milestones_read },
      { permission: PERMISSIONS.milestones_review },
    ]);
  }

  it("allows assigned TALENT to submit deliverable and logs activity + audit atomically", async () => {
    mockTalentAuth();
    txMilestoneFindUniqueMock.mockResolvedValue({
      id: MILESTONE_ID,
      orgId: ORG_ID,
      pilotId: PILOT_ID,
      assignedTalentId: TALENT_PROFILE_ID,
      status: MilestoneStatus.IN_PROGRESS,
      deliverableUrl: null,
    });
    txMilestoneUpdateManyMock.mockResolvedValue({ count: 1 });
    txMilestoneFindUniqueOrThrowMock.mockResolvedValue({
      id: MILESTONE_ID,
      orgId: ORG_ID,
      pilotId: PILOT_ID,
      assignedTalentId: TALENT_PROFILE_ID,
      status: MilestoneStatus.SUBMITTED,
      deliverableUrl: "https://github.com/org/repo/pull/7",
      activityLogs: [],
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/submit`)
      .set("Authorization", "Bearer talent-token")
      .send({
        deliverableUrl: "https://github.com/org/repo/pull/7",
        note: "Implemented milestone 1",
      });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(MilestoneStatus.SUBMITTED);
    expect(txActivityCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          milestoneId: MILESTONE_ID,
          hoursLogged: 0,
          deliverableUrl: "https://github.com/org/repo/pull/7",
          previousStatus: MilestoneStatus.IN_PROGRESS,
          newStatus: MilestoneStatus.SUBMITTED,
          note: "Implemented milestone 1",
        }),
      }),
    );
    expect(txAuditCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entityType: AUDIT_ENTITY_TYPES.milestone,
          action: AUDIT_ACTIONS.milestone_status_changed,
        }),
      }),
    );
  });

  it("allows own-org CLIENT to request REVISION with mandatory note and rejects empty note with 400", async () => {
    mockClientAuth(ORG_ID);
    const app = createApp();

    const badRes = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/review`)
      .set("Authorization", "Bearer client-token")
      .send({ decision: "REVISION", note: "   " });

    expect(badRes.status).toBe(400);
    expect(txMilestoneUpdateManyMock).not.toHaveBeenCalled();

    txMilestoneFindUniqueMock.mockResolvedValue({
      id: MILESTONE_ID,
      orgId: ORG_ID,
      pilotId: PILOT_ID,
      assignedTalentId: TALENT_PROFILE_ID,
      status: MilestoneStatus.SUBMITTED,
      deliverableUrl: "https://github.com/org/repo/pull/7",
    });
    txMilestoneUpdateManyMock.mockResolvedValue({ count: 1 });
    txMilestoneFindUniqueOrThrowMock.mockResolvedValue({
      id: MILESTONE_ID,
      orgId: ORG_ID,
      pilotId: PILOT_ID,
      status: MilestoneStatus.REVISION,
      activityLogs: [
        {
          id: "log-1",
          newStatus: MilestoneStatus.REVISION,
          note: "Please add mobile responsive checks",
          createdAt: new Date().toISOString(),
          actor: {
            id: "user-client-1",
            fullName: "Client Lead",
            role: UserRole.CLIENT,
          },
        },
      ],
    });

    const okRes = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/review`)
      .set("Authorization", "Bearer client-token")
      .send({
        decision: "REVISION",
        note: "Please add mobile responsive checks",
      });

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.status).toBe(MilestoneStatus.REVISION);
    expect(okRes.body.data.latestRevisionNote).toBe(
      "Please add mobile responsive checks",
    );
  });

  it("returns 409 when CLIENT attempts to approve a PENDING milestone", async () => {
    mockClientAuth(ORG_ID);
    txMilestoneFindUniqueMock.mockResolvedValue({
      id: MILESTONE_ID,
      orgId: ORG_ID,
      pilotId: PILOT_ID,
      assignedTalentId: TALENT_PROFILE_ID,
      status: MilestoneStatus.PENDING,
      deliverableUrl: null,
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/review`)
      .set("Authorization", "Bearer client-token")
      .send({ decision: "APPROVED" });

    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe("INVALID_MILESTONE_TRANSITION");
  });

  it("blocks TALENT from calling /review with 403 and blocks cross-org CLIENT with 403", async () => {
    mockTalentAuth();
    const app = createApp();
    const talentReviewRes = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/review`)
      .set("Authorization", "Bearer talent-token")
      .send({ decision: "APPROVED" });

    expect(talentReviewRes.status).toBe(403);

    clearPermissionCache();
    mockClientAuth("99999999-9999-4999-8999-999999999999");
    txMilestoneFindUniqueMock.mockResolvedValue({
      id: MILESTONE_ID,
      orgId: ORG_ID,
      pilotId: PILOT_ID,
      assignedTalentId: TALENT_PROFILE_ID,
      status: MilestoneStatus.SUBMITTED,
      deliverableUrl: "https://github.com/org/repo/pull/7",
    });

    const crossOrgRes = await request(app)
      .post(`/api/milestones/${MILESTONE_ID}/review`)
      .set("Authorization", "Bearer client-token")
      .send({ decision: "APPROVED" });

    expect(crossOrgRes.status).toBe(403);
    expect(crossOrgRes.body.error?.code).toBe("FORBIDDEN");
  });
});
