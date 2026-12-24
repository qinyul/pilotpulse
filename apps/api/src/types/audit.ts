import type { Prisma } from '@prisma/client';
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
