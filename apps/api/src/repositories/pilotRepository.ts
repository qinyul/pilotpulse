import { PilotStatus, type Prisma } from "@prisma/client";
import { withUserRls } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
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

      await tx.auditLog.create({
        data: {
          entityType: "PilotRequest",
          entityId: created.id,
          action: "PILOT_CREATED",
          actorId: audit.actorId,
          metadata: {
            status: audit.status,
            budgetHours: created.budgetHours,
            durationWeeks: audit.durationWeeks,
            budgetUsdCap: audit.budgetUsdCap,
            targetStartDate: audit.targetStartDate,
          },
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

      await tx.auditLog.create({
        data: {
          entityType: "PilotRequest",
          entityId: params.pilotId,
          action: "TALENT_ASSIGNED",
          actorId: params.actorId,
          metadata: {
            assignmentId: assignment.id,
            talentProfileId: params.talentProfileId,
            previousStatus: PilotStatus.CURATING,
            newStatus: PilotStatus.ACTIVE_PILOT,
            matchScore: params.matchScore,
          },
        },
      });

      return { pilot: updatedPilot, assignment };
    });
  },
};
