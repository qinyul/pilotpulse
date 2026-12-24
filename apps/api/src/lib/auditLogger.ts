import { Prisma } from '@prisma/client';
import type { AuditActorRole } from '@pilotpulse/shared';

export interface RecordAuditLogInput {
  entityType: string;
  entityId: string;
  action: string;
  actorId: string;
  actorRole: AuditActorRole;
  previousState?: Prisma.InputJsonValue | null;
  newState?: Prisma.InputJsonValue | null;
  ipAddress?: string | null;
  metadata?: Prisma.InputJsonValue;
}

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
