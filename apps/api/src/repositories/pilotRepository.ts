import { PilotStatus, UserRole, type Prisma } from "@prisma/client";
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  ERROR_CODES,
} from "@pilotpulse/shared";
import {
  assertValidPilotTransition,
  computeCurationDeadline,
} from "../domain/pilotStateMachine";
import { recordAuditLog } from "../lib/auditLogger";
import { withUserRls } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import type { PilotHoursCapBelowLoggedDetails } from "../types/milestones";
import type {
  PilotAuditRecordData,
  PilotCreateRecordData,
} from "../types/pilots";

export const pilotSelect = {
  id: true,
  organizationId: true,
  createdById: true,
  title: true,
  description: true,
  requiredSkills: true,
  budgetHours: true,
  durationWeeks: true,
  budgetUsdCap: true,
  targetStartDate: true,
  status: true,
  curationDeadlineAt: true,
  createdAt: true,
  updatedAt: true,
  organization: {
    select: {
      id: true,
      name: true,
    },
  },
  createdBy: {
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
    },
  },
} as const;

export async function assertPilotHoursCapNotBelowLogged(
  tx: Prisma.TransactionClient,
  pilotId: string,
  requestedHoursCap: number,
): Promise<void> {
  const rows = await tx.$queryRaw<
    Array<{ total_billable: Prisma.Decimal | string | number }>
  >`SELECT COALESCE(SUM(logged_hours), 0) AS total_billable FROM public.milestones WHERE pilot_id = ${pilotId}::uuid`;

  const currentLoggedHours = Number(rows[0]?.total_billable ?? 0);
  const requestedCents = Math.round(requestedHoursCap * 100);
  const loggedCents = Math.round(currentLoggedHours * 100);

  if (requestedCents < loggedCents) {
    const details: PilotHoursCapBelowLoggedDetails = {
      pilotId,
      requestedHoursCap,
      currentLoggedHours,
    };
    throw new AppError(
      400,
      ERROR_CODES.pilot_hours_cap_below_logged,
      `Hours cap (${requestedHoursCap}h) cannot be lower than already logged billable hours (${currentLoggedHours}h).`,
      details,
    );
  }
}

export const pilotRepository = {
  async findManyByFilter(
    supabaseUserId: string,
    where: Prisma.PilotRequestWhereInput,
    orderBy:
      | Prisma.PilotRequestOrderByWithRelationInput
      | Prisma.PilotRequestOrderByWithRelationInput[] = { createdAt: "desc" },
  ) {
    return withUserRls(supabaseUserId, (tx) =>
      tx.pilotRequest.findMany({
        where,
        select: pilotSelect,
        orderBy,
      }),
    );
  },

  async createWithAudit(
    supabaseUserId: string,
    data: PilotCreateRecordData,
    audit: PilotAuditRecordData,
  ) {
    return withUserRls(supabaseUserId, async (tx) => {
      const created = await tx.pilotRequest.create({
        data,
        select: pilotSelect,
      });

      await recordAuditLog(tx, {
        entityType: AUDIT_ENTITY_TYPES.pilot_request,
        entityId: created.id,
        action: AUDIT_ACTIONS.pilot_created,
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        previousState: null,
        newState: {
          status: audit.status,
          budgetHours: Number(created.budgetHours),
          durationWeeks: audit.durationWeeks,
          budgetUsdCap: audit.budgetUsdCap,
          targetStartDate: audit.targetStartDate,
        },
        ipAddress: audit.ipAddress ?? null,
        metadata: {
          status: audit.status,
          budgetHours: Number(created.budgetHours),
          durationWeeks: audit.durationWeeks,
          budgetUsdCap: audit.budgetUsdCap,
          targetStartDate: audit.targetStartDate,
        },
      });

      return created;
    });
  },

  async assignTalentAtomic(
    supabaseUserId: string,
    params: {
      pilotId: string;
      talentProfileId: string;
      matchScore: number;
      actorId: string;
      actorRole: UserRole;
      ipAddress?: string | null;
    },
  ) {
    return withUserRls(supabaseUserId, async (tx) => {
      // Allow BREACHED pilots (past curationDeadlineAt) as long as status is still CURATING
      const transition = await tx.pilotRequest.updateMany({
        where: { id: params.pilotId, status: PilotStatus.CURATING },
        data: { status: PilotStatus.ACTIVE_PILOT },
      });

      if (transition.count === 0) {
        const existing = await tx.pilotRequest.findUnique({
          where: { id: params.pilotId },
          select: { status: true },
        });
        if (!existing) {
          throw new AppError(404, "NOT_FOUND", "Pilot request not found");
        }
        const message =
          existing.status === PilotStatus.ACTIVE_PILOT
            ? "Talent has already been assigned to this pilot (possibly by another admin). Please refresh the queue."
            : `This pilot can no longer be assigned because its status is already ${existing.status}. Please refresh the queue.`;

        throw new AppError(409, "INVALID_STATUS_TRANSITION", message);
      }

      const talent = await tx.talentProfile.findUnique({
        where: { id: params.talentProfileId },
        select: { id: true, userId: true },
      });

      if (!talent) {
        throw new AppError(404, "NOT_FOUND", "Talent profile not found");
      }

      const assignment = await tx.pilotAssignment.create({
        data: {
          pilotRequestId: params.pilotId,
          talentProfileId: params.talentProfileId,
          matchScore: params.matchScore,
        },
        select: {
          id: true,
          pilotRequestId: true,
          talentProfileId: true,
          matchScore: true,
          assignedAt: true,
        },
      });

      const updatedPilot = await tx.pilotRequest.findUniqueOrThrow({
        where: { id: params.pilotId },
        select: pilotSelect,
      });

      await recordAuditLog(tx, {
        entityType: AUDIT_ENTITY_TYPES.pilot_request,
        entityId: params.pilotId,
        action: AUDIT_ACTIONS.talent_assigned,
        actorId: params.actorId,
        actorRole: params.actorRole,
        previousState: { status: PilotStatus.CURATING },
        newState: {
          status: PilotStatus.ACTIVE_PILOT,
          assignmentId: assignment.id,
          talentProfileId: params.talentProfileId,
          matchScore: params.matchScore,
        },
        ipAddress: params.ipAddress ?? null,
        metadata: {
          assignmentId: assignment.id,
          talentProfileId: params.talentProfileId,
          previousStatus: PilotStatus.CURATING,
          newStatus: PilotStatus.ACTIVE_PILOT,
          matchScore: params.matchScore,
        },
      });

      return { pilot: updatedPilot, assignment };
    });
  },

  async transitionPilotStatusAtomic(
    supabaseUserId: string,
    params: {
      pilotId: string;
      targetStatus: PilotStatus;
      actorId: string;
      actorRole: UserRole;
      actorOrganizationId: string | null;
      reason?: string;
      ipAddress?: string | null;
    },
  ) {
    return withUserRls(supabaseUserId, async (tx) => {
      const pilot = await tx.pilotRequest.findUnique({
        where: { id: params.pilotId },
        select: {
          id: true,
          status: true,
          organizationId: true,
          curationDeadlineAt: true,
          _count: { select: { assignments: true } },
        },
      });

      if (!pilot) {
        throw new AppError(404, "NOT_FOUND", "Pilot request not found");
      }

      if (
        params.actorRole === UserRole.CLIENT &&
        pilot.organizationId !== params.actorOrganizationId
      ) {
        throw new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to transition a pilot outside your organization",
        );
      }

      assertValidPilotTransition(
        pilot.status,
        params.targetStatus,
        params.actorRole,
      );

      if (
        params.targetStatus === PilotStatus.ACTIVE_PILOT &&
        pilot._count.assignments < 1
      ) {
        throw new AppError(
          400,
          "MISSING_TALENT_ASSIGNMENT",
          "At least 1 confirmed talent assignment is required before activating a pilot",
        );
      }

      const curationDeadlineAt =
        params.targetStatus === PilotStatus.CURATING &&
        !pilot.curationDeadlineAt
          ? computeCurationDeadline()
          : undefined;

      const updateData: Prisma.PilotRequestUpdateManyMutationInput = {
        status: params.targetStatus,
        ...(curationDeadlineAt ? { curationDeadlineAt } : {}),
      };

      const result = await tx.pilotRequest.updateMany({
        where: { id: params.pilotId, status: pilot.status },
        data: updateData,
      });

      if (result.count === 0) {
        throw new AppError(
          409,
          "CONCURRENT_STATUS_MODIFICATION",
          "Pilot status was updated by another request. Please refresh and try again.",
        );
      }

      await recordAuditLog(tx, {
        entityType: AUDIT_ENTITY_TYPES.pilot_request,
        entityId: params.pilotId,
        action: AUDIT_ACTIONS.pilot_status_changed,
        actorId: params.actorId,
        actorRole: params.actorRole,
        previousState: { status: pilot.status },
        newState: {
          status: params.targetStatus,
          ...(curationDeadlineAt
            ? { curationDeadlineAt: curationDeadlineAt.toISOString() }
            : {}),
        },
        ipAddress: params.ipAddress ?? null,
        metadata: {
          previousStatus: pilot.status,
          newStatus: params.targetStatus,
          actorRole: params.actorRole,
          reason: params.reason ?? null,
          ...(curationDeadlineAt
            ? { curationDeadlineAt: curationDeadlineAt.toISOString() }
            : {}),
        },
      });

      return tx.pilotRequest.findUniqueOrThrow({
        where: { id: params.pilotId },
        select: pilotSelect,
      });
    });
  },
};
