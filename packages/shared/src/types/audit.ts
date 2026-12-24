import type { UserRole } from '../../types';

export type AuditActorRole = UserRole | 'SYSTEM';

export interface AuditLogItem {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  actorId: string;
  actorUserId: string;
  actorRole: AuditActorRole | null;
  previousState: Record<string, unknown> | null;
  newState: Record<string, unknown> | null;
  ipAddress: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  timestamp: string;
}
