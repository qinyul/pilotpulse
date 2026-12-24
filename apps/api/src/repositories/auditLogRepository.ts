import type { Prisma } from '@prisma/client';
import { withUserRls } from '../lib/prisma';

export const auditLogSelect = {
  id: true,
  entityType: true,
  entityId: true,
  action: true,
  actorId: true,
  actorRole: true,
  previousState: true,
  newState: true,
  ipAddress: true,
  metadata: true,
  createdAt: true,
} as const;

export const auditLogRepository = {
  async findMany(
    supabaseUserId: string,
    params: {
      where: Prisma.AuditLogWhereInput;
      take: number;
      skip: number;
    },
  ) {
    return withUserRls(supabaseUserId, (tx) =>
      tx.auditLog.findMany({
        where: params.where,
        select: auditLogSelect,
        orderBy: { createdAt: 'desc' },
        take: params.take,
        skip: params.skip,
      }),
    );
  },
};
