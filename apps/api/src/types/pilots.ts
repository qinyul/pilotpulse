import type { PilotStatus, UserRole } from '@prisma/client';

export interface PilotCreateRecordData {
  organizationId: string;
  createdById: string;
  title: string;
  description: string;
  requiredSkills: string[];
  budgetHours: number;
  durationWeeks: number;
  budgetUsdCap: number;
  targetStartDate: Date;
  status: PilotStatus;
  curationDeadlineAt: Date | null;
}

export interface PilotAuditRecordData {
  actorId: string;
  actorRole: UserRole;
  ipAddress?: string | null;
  status: PilotStatus;
  budgetHours: number;
  durationWeeks: number;
  budgetUsdCap: number;
  targetStartDate: string;
}

export interface HealthStatusResult {
  status: 'ok';
  service: string;
  database: 'ok' | 'unavailable';
  timestamp: string;
}
