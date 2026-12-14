import { PilotStatus, type Prisma } from '@prisma/client';
import { withUserRls } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import type { PilotAuditRecordData, PilotCreateRecordData } from '../types/pilots';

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
  async findManyByFilter(supabaseUserId: string, where: Prisma.PilotRequestWhereInput) {
    return withUserRls(supabaseUserId, (tx) =>
      tx.pilotRequest.findMany({
        where,
        select: pilotSelect,
        orderBy: { createdAt: 'desc' },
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
          entityType: 'PilotRequest',
          entityId: created.id,
          action: 'PILOT_CREATED',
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
      const pilot = await tx.pilotRequest.findUnique({
        where: { id: params.pilotId },
        select: { id: true, status: true, curationDeadlineAt: true },
      });

      if (!pilot) {
        throw new AppError(404, 'NOT_FOUND', 'Pilot request not found');
      }

      // Allow BREACHED pilots (past curationDeadlineAt) as long as status is still CURATING
      if (pilot.status !== PilotStatus.CURATING) {
        throw new AppError(
          409,
          'INVALID_STATUS_TRANSITION',
          `Pilot must be in CURATING status to assign talent (current: ${pilot.status})`,
        );
      }

      const talent = await tx.talentProfile.findUnique({
        where: { id: params.talentProfileId },
        select: { id: true, userId: true },
      });

      if (!talent) {
        throw new AppError(404, 'NOT_FOUND', 'Talent profile not found');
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

      const updatedPilot = await tx.pilotRequest.update({
        where: { id: params.pilotId },
        data: { status: PilotStatus.ACTIVE_PILOT },
        select: pilotSelect,
      });

      await tx.auditLog.create({
        data: {
          entityType: 'PilotRequest',
          entityId: params.pilotId,
          action: 'TALENT_ASSIGNED',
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
