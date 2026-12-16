import { PilotStatus, UserRole } from '@prisma/client';
import { AppError } from '../middleware/errorHandler';

export const CURATION_SLA_HOURS = 48;
const MS_PER_HOUR = 60 * 60 * 1000;

export const ALLOWED_PILOT_TRANSITIONS: Record<PilotStatus, readonly PilotStatus[]> = {
  [PilotStatus.DRAFT]: [PilotStatus.CURATING, PilotStatus.CANCELLED],
  [PilotStatus.CURATING]: [PilotStatus.ACTIVE_PILOT, PilotStatus.CANCELLED],
  [PilotStatus.ACTIVE_PILOT]: [PilotStatus.COMPLETED, PilotStatus.CANCELLED],
  [PilotStatus.COMPLETED]: [],
  [PilotStatus.CANCELLED]: [],
};

export type PilotTransitionKey = `${PilotStatus}->${PilotStatus}`;

export const TRANSITION_ALLOWED_ROLES: Partial<Record<PilotTransitionKey, readonly UserRole[]>> = {
  [`${PilotStatus.DRAFT}->${PilotStatus.CURATING}`]: [UserRole.CLIENT, UserRole.ADMIN],
  [`${PilotStatus.DRAFT}->${PilotStatus.CANCELLED}`]: [UserRole.CLIENT, UserRole.ADMIN],
  [`${PilotStatus.CURATING}->${PilotStatus.ACTIVE_PILOT}`]: [UserRole.ADMIN],
  [`${PilotStatus.CURATING}->${PilotStatus.CANCELLED}`]: [UserRole.CLIENT, UserRole.ADMIN],
  [`${PilotStatus.ACTIVE_PILOT}->${PilotStatus.COMPLETED}`]: [UserRole.ADMIN, UserRole.CLIENT],
  [`${PilotStatus.ACTIVE_PILOT}->${PilotStatus.CANCELLED}`]: [UserRole.ADMIN],
};

export function assertValidPilotTransition(
  from: PilotStatus,
  to: PilotStatus,
  role: UserRole,
): void {
  const allowedNext = ALLOWED_PILOT_TRANSITIONS[from];

  if (from === to || !allowedNext.includes(to)) {
    const allowedSummary =
      allowedNext.length > 0 ? allowedNext.join(', ') : 'none (terminal state)';
    throw new AppError(
      400,
      'INVALID_STATUS_TRANSITION',
      `Invalid pilot status transition from ${from} to ${to}. Allowed next states: ${allowedSummary}.`,
    );
  }

  const transitionKey: PilotTransitionKey = `${from}->${to}`;
  const allowedRoles = TRANSITION_ALLOWED_ROLES[transitionKey] ?? [];

  if (!allowedRoles.includes(role)) {
    throw new AppError(
      403,
      'FORBIDDEN_TRANSITION',
      `Role ${role} is not permitted to transition pilot from ${from} to ${to}.`,
    );
  }
}

export function computeCurationDeadline(now: Date = new Date()): Date {
  return new Date(now.getTime() + CURATION_SLA_HOURS * MS_PER_HOUR);
}
