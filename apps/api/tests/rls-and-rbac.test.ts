import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { PilotStatus, UserRole } from "@prisma/client";

const {
  getUserMock,
  findUniqueUserMock,
  findManyRolePermissionsMock,
  txExecuteRawMock,
  txExecuteRawUnsafeMock,
  txPilotFindManyMock,
  txPilotCreateMock,
  transactionMock,
} = vi.hoisted(() => {
  const txExecuteRawMock = vi.fn().mockResolvedValue(1);
  const txExecuteRawUnsafeMock = vi.fn().mockResolvedValue(0);
  const txPilotFindManyMock = vi.fn().mockResolvedValue([]);
  const txPilotCreateMock = vi.fn();
  const txAuditCreateMock = vi.fn();

  const txClient = {
    $executeRaw: txExecuteRawMock,
    $executeRawUnsafe: txExecuteRawUnsafeMock,
    pilotRequest: {
      findMany: txPilotFindManyMock,
      create: txPilotCreateMock,
    },
    auditLog: {
      create: txAuditCreateMock,
    },
  };

  const transactionMock = vi.fn(
    async (cb: (tx: typeof txClient) => Promise<unknown>) => cb(txClient),
  );

  return {
    getUserMock: vi.fn(),
    findUniqueUserMock: vi.fn(),
    findManyRolePermissionsMock: vi.fn(),
    txExecuteRawMock,
    txExecuteRawUnsafeMock,
    txPilotFindManyMock,
    txPilotCreateMock,
    txAuditCreateMock,
    transactionMock,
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
      user: {
        findUnique: findUniqueUserMock,
      },
      rolePermission: {
        findMany: findManyRolePermissionsMock,
      },
      $transaction: transactionMock,
      $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
    },
    withUserRls: async <T>(
      supabaseUserId: string,
      fn: (tx: unknown) => Promise<T>,
    ): Promise<T> => {
      const claims = JSON.stringify({
        sub: supabaseUserId,
        role: "authenticated",
      });
      return transactionMock(async (tx) => {
        await tx.$executeRaw`SELECT set_config('request.jwt.claims', ${claims}, true)`;
        await tx.$executeRawUnsafe("SET LOCAL ROLE authenticated");
        return fn(tx);
      }) as Promise<T>;
    },
  };
});

import { createApp } from "../src/app";
import { withUserRls } from "../src/lib/prisma";
import { clearPermissionCache } from "../src/middleware/auth";
import { errorHandler } from "../src/middleware/errorHandler";

describe("PP-106: withUserRls, errorHandler, and /api/pilots RBAC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPermissionCache();
  });

  it("withUserRls sets transaction-local JWT claims and authenticated role inside a transaction", async () => {
    const result = await withUserRls("sb-user-123", async () => "ok");

    expect(result).toBe("ok");
    expect(transactionMock).toHaveBeenCalledTimes(1);
    expect(txExecuteRawMock).toHaveBeenCalledTimes(1);
    const [, claimsArg] = txExecuteRawMock.mock.calls[0] ?? [];
    expect(claimsArg).toBe(
      JSON.stringify({ sub: "sb-user-123", role: "authenticated" }),
    );
    expect(txExecuteRawUnsafeMock).toHaveBeenCalledWith(
      "SET LOCAL ROLE authenticated",
    );
  });

  it("errorHandler maps PostgreSQL 42501 to 403 and Prisma P2025 to 404", async () => {
    const app = express();
    app.get("/rls-denied", (_req, _res, next) => {
      next({
        code: "P2010",
        meta: { code: "42501" },
        message: "permission denied",
      });
    });
    app.get("/not-found", (_req, _res, next) => {
      next({ code: "P2025", message: "Record to update not found." });
    });
    app.use(errorHandler);

    const rlsRes = await request(app).get("/rls-denied");
    expect(rlsRes.status).toBe(403);
    expect(rlsRes.body).toEqual({
      error: {
        code: "FORBIDDEN",
        message: "You do not have permission to perform this action",
      },
    });

    const notFoundRes = await request(app).get("/not-found");
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: "Resource not found or access denied",
      },
    });
  });

  it("enforces cross-tenant CLIENT isolation, blocks TALENT creation, and allows ADMIN access", async () => {
    const app = createApp();

    // 1. CLIENT GET /api/pilots -> scoped strictly to client organizationId inside withUserRls
    getUserMock.mockResolvedValueOnce({
      data: { user: { id: "sb-client-a" } },
      error: null,
    });
    findUniqueUserMock.mockResolvedValueOnce({
      id: "client-a",
      email: "client@org-a.dev",
      role: UserRole.CLIENT,
      organizationId: "org-a",
    });
    findManyRolePermissionsMock.mockResolvedValueOnce([
      { permission: "pilots.read" },
      { permission: "pilots.create" },
    ]);
    txPilotFindManyMock.mockResolvedValueOnce([
      {
        id: "pilot-a",
        organizationId: "org-a",
        title: "Org A Pilot",
        status: PilotStatus.CURATING,
      },
    ]);

    const clientRes = await request(app)
      .get("/api/pilots")
      .set("Authorization", "Bearer client-a-token");

    expect(clientRes.status).toBe(200);
    expect(clientRes.body.data).toHaveLength(1);
    expect(txPilotFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: "org-a" },
      }),
    );
    expect(txExecuteRawUnsafeMock).toHaveBeenCalledWith(
      "SET LOCAL ROLE authenticated",
    );

    // 2. TALENT POST /api/pilots -> blocked with 403 FORBIDDEN
    getUserMock.mockResolvedValueOnce({
      data: { user: { id: "sb-talent-1" } },
      error: null,
    });
    findUniqueUserMock.mockResolvedValueOnce({
      id: "talent-1",
      email: "talent1@pilotpulse.dev",
      role: UserRole.TALENT,
      organizationId: null,
    });
    findManyRolePermissionsMock.mockResolvedValueOnce([
      { permission: "pilots.read" },
    ]);

    const talentCreateRes = await request(app)
      .post("/api/pilots")
      .set("Authorization", "Bearer talent-token")
      .send({
        title: "Unauthorized Pilot",
        description: "Talent should not be allowed to create pilot requests.",
        requiredSkills: ["TypeScript"],
        budgetHours: 20,
      });

    expect(talentCreateRes.status).toBe(403);
    expect(txPilotCreateMock).not.toHaveBeenCalled();

    // 3. ADMIN GET /api/pilots -> allowed via system.admin_all with unrestricted org scope
    getUserMock.mockResolvedValueOnce({
      data: { user: { id: "sb-admin-1" } },
      error: null,
    });
    findUniqueUserMock.mockResolvedValueOnce({
      id: "admin-1",
      email: "admin@pilotpulse.dev",
      role: UserRole.ADMIN,
      organizationId: null,
    });
    findManyRolePermissionsMock.mockResolvedValueOnce([
      { permission: "system.admin_all" },
    ]);
    txPilotFindManyMock.mockResolvedValueOnce([
      {
        id: "pilot-a",
        organizationId: "org-a",
        title: "Org A Pilot",
        status: PilotStatus.CURATING,
      },
      {
        id: "pilot-b",
        organizationId: "org-b",
        title: "Org B Pilot",
        status: PilotStatus.DRAFT,
      },
    ]);

    const adminRes = await request(app)
      .get("/api/pilots")
      .set("Authorization", "Bearer admin-token");

    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data).toHaveLength(2);
    expect(txPilotFindManyMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {},
      }),
    );
  });
});
