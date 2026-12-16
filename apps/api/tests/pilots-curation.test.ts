import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { PilotStatus, UserRole } from "@prisma/client";

const {
  getUserMock,
  findUniqueUserMock,
  findManyRolePermissionsMock,
  txPilotFindManyMock,
  txPilotUpdateManyMock,
  txPilotFindUniqueMock,
  txAssignmentCreateMock,
  transactionMock,
} = vi.hoisted(() => {
  const txPilotFindManyMock = vi.fn();
  const txPilotUpdateManyMock = vi.fn();
  const txPilotFindUniqueMock = vi.fn();
  const txPilotFindUniqueOrThrowMock = vi.fn();
  const txTalentFindUniqueMock = vi.fn();
  const txAssignmentCreateMock = vi.fn();
  const txAuditCreateMock = vi.fn();

  const txClient = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $executeRawUnsafe: vi.fn().mockResolvedValue(0),
    pilotRequest: {
      findMany: txPilotFindManyMock,
      updateMany: txPilotUpdateManyMock,
      findUnique: txPilotFindUniqueMock,
      findUniqueOrThrow: txPilotFindUniqueOrThrowMock,
    },
    talentProfile: {
      findUnique: txTalentFindUniqueMock,
    },
    pilotAssignment: {
      create: txAssignmentCreateMock,
    },
    auditLog: {
      create: txAuditCreateMock,
    },
  };

  return {
    getUserMock: vi.fn(),
    findUniqueUserMock: vi.fn(),
    findManyRolePermissionsMock: vi.fn(),
    txPilotFindManyMock,
    txPilotUpdateManyMock,
    txPilotFindUniqueMock,
    txPilotFindUniqueOrThrowMock,
    txTalentFindUniqueMock,
    txAssignmentCreateMock,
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

const PILOT_ID = "11111111-1111-4111-8111-111111111111";
const TALENT_ID = "22222222-2222-4222-8222-222222222222";

describe("PP-115: Admin curation hardening (status validation, urgency sort, atomic assign)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPermissionCache();

    getUserMock.mockResolvedValue({
      data: { user: { id: "supa-admin-1", email: "admin@pilotpulse.dev" } },
      error: null,
    });
    findUniqueUserMock.mockResolvedValue({
      id: "user-admin-1",
      supabaseUserId: "supa-admin-1",
      email: "admin@pilotpulse.dev",
      role: UserRole.ADMIN,
      organizationId: null,
    });
    findManyRolePermissionsMock.mockResolvedValue([
      { permission: "system.admin_all" },
    ]);
  });

  it("returns 400 Bad Request when ?status= query param is invalid", async () => {
    const app = createApp();
    const res = await request(app)
      .get("/api/pilots?status=TYPO")
      .set("Authorization", "Bearer valid-admin-token");

    expect(res.status).toBe(400);
    expect(txPilotFindManyMock).not.toHaveBeenCalled();
  });

  it("orders CURATING pilots by curationDeadlineAt ASC (nulls last) then createdAt ASC", async () => {
    txPilotFindManyMock.mockResolvedValue([]);
    const app = createApp();
    const res = await request(app)
      .get("/api/pilots?status=CURATING")
      .set("Authorization", "Bearer valid-admin-token");

    expect(res.status).toBe(200);
    expect(txPilotFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: PilotStatus.CURATING },
        orderBy: [
          { curationDeadlineAt: { sort: "asc", nulls: "last" } },
          { createdAt: "asc" },
        ],
      }),
    );
  });

  it("returns 409 with already-assigned message when pilot is already ACTIVE_PILOT", async () => {
    txPilotUpdateManyMock.mockResolvedValue({ count: 0 });
    txPilotFindUniqueMock.mockResolvedValue({
      status: PilotStatus.ACTIVE_PILOT,
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/pilots/${PILOT_ID}/assign`)
      .set("Authorization", "Bearer valid-admin-token")
      .send({ talentId: TALENT_ID, matchScore: 0.92 });

    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe("INVALID_STATUS_TRANSITION");
    expect(res.body.error?.message).toBe(
      "Talent has already been assigned to this pilot (possibly by another admin). Please refresh the queue.",
    );
    expect(txAssignmentCreateMock).not.toHaveBeenCalled();
  });

  it("returns 409 with status-specific message when pilot is in another non-CURATING status", async () => {
    txPilotUpdateManyMock.mockResolvedValue({ count: 0 });
    txPilotFindUniqueMock.mockResolvedValue({
      status: PilotStatus.COMPLETED,
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/pilots/${PILOT_ID}/assign`)
      .set("Authorization", "Bearer valid-admin-token")
      .send({ talentId: TALENT_ID, matchScore: 0.92 });

    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe("INVALID_STATUS_TRANSITION");
    expect(res.body.error?.message).toBe(
      `This pilot can no longer be assigned because its status is already ${PilotStatus.COMPLETED}. Please refresh the queue.`,
    );
    expect(txAssignmentCreateMock).not.toHaveBeenCalled();
  });

  it("returns 404 NOT_FOUND when atomic updateMany matches 0 rows and pilot does not exist", async () => {
    txPilotUpdateManyMock.mockResolvedValue({ count: 0 });
    txPilotFindUniqueMock.mockResolvedValue(null);

    const app = createApp();
    const res = await request(app)
      .post(`/api/pilots/${PILOT_ID}/assign`)
      .set("Authorization", "Bearer valid-admin-token")
      .send({ talentId: TALENT_ID, matchScore: 0.92 });

    expect(res.status).toBe(404);
    expect(res.body.error?.code).toBe("NOT_FOUND");
    expect(txAssignmentCreateMock).not.toHaveBeenCalled();
  });
});
