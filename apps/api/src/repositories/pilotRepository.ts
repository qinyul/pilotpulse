import type { Prisma } from '@prisma/client';
import { withUserRls } from '../lib/prisma';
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
};
