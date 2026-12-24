import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { auditLogRepository } from '../repositories/auditLogRepository';
import type { AuthUser } from '../types/auth';

const listAuditLogsQuerySchema = z.object({
  entityType: z.string().trim().min(1).max(100).optional(),
  entityId: z.string().uuid().optional(),
  action: z.string().trim().min(1).max(100).optional(),
  actorId: z.string().uuid().optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const auditLogService = {
  async listAuditLogs(user: AuthUser, rawQuery: unknown) {
    const query = listAuditLogsQuerySchema.parse(rawQuery ?? {});

    const where: Prisma.AuditLogWhereInput = {
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(query.actorId ? { actorId: query.actorId } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const rows = await auditLogRepository.findMany(user.supabaseUserId, {
      where,
      take: query.limit,
      skip: query.offset,
    });

    return rows.map((row) => ({
      ...row,
      actorUserId: row.actorId,
      timestamp: row.createdAt,
    }));
  },
};
