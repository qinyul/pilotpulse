import { Prisma } from '@prisma/client';
import type { RecordAuditLogInput } from '../types/audit';

export async function recordAuditLog(
  tx: Prisma.TransactionClient,
  input: RecordAuditLogInput,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      actorId: input.actorId,
      actorRole: input.actorRole,
      previousState: input.previousState ?? Prisma.JsonNull,
      newState: input.newState ?? Prisma.JsonNull,
      ipAddress: input.ipAddress ?? null,
      metadata: input.metadata ?? {},
    },
  });
}
