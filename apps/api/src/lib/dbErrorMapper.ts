import { ERROR_CODES } from '@pilotpulse/shared';
import { logger } from './logger';
import type {
  DatabaseErrorLike,
  DbErrorLogContext,
  MappedDbError,
} from '../types/database';

interface CheckViolationRule {
  matches: (message: string) => boolean;
  mapped: MappedDbError;
  logMessage: string;
}

function extractErrorMessage(err: DatabaseErrorLike): string {
  const parts: string[] = [];
  if (typeof err.message === 'string') parts.push(err.message);
  const metaMessage = (err.meta as { message?: unknown } | undefined)?.message;
  if (typeof metaMessage === 'string') parts.push(metaMessage);
  return parts.join(' ');
}

export function hasPostgresSqlState(err: unknown, sqlState: string): boolean {
  if (!err || typeof err !== 'object') return false;
  const dbErr = err as DatabaseErrorLike;

  if (dbErr.code === sqlState) return true;
  if (dbErr.meta?.code === sqlState) return true;
  if (dbErr.meta?.driverAdapterError?.cause?.originalCode === sqlState) return true;
  if (
    dbErr.code === 'P2010' &&
    new RegExp(`\\b${sqlState}\\b`).test(extractErrorMessage(dbErr))
  ) {
    return true;
  }

  return false;
}

function isPrismaNotFound(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as DatabaseErrorLike).code === 'P2025';
}

function isHoursCapExceededMessage(message: string): boolean {
  return /Total billable logged hours.*would exceed pilot hours_cap/i.test(message);
}

function isHoursCapUnderflowMessage(message: string): boolean {
  return /Cannot lower pilot hours_cap.*below already logged billable hours/i.test(message);
}

const CHECK_VIOLATION_RULES: readonly CheckViolationRule[] = [
  {
    matches: isHoursCapExceededMessage,
    mapped: {
      statusCode: 409,
      code: ERROR_CODES.pilot_hours_cap_exceeded,
      message: 'Total billable logged hours would exceed the pilot contracted hours cap.',
    },
    logMessage: 'PostgreSQL trigger rejected billable hours exceeding pilot hours_cap',
  },
  {
    matches: isHoursCapUnderflowMessage,
    mapped: {
      statusCode: 409,
      code: ERROR_CODES.pilot_hours_cap_below_logged,
      message: 'Cannot lower pilot hours cap below already logged billable hours.',
    },
    logMessage: 'PostgreSQL trigger rejected pilot hours_cap underflow',
  },
];

const FALLBACK_CHECK_VIOLATION: Omit<CheckViolationRule, 'matches'> = {
  mapped: {
    statusCode: 400,
    code: ERROR_CODES.check_constraint_violation,
    message: 'Input violates a database integrity constraint',
  },
  logMessage: 'PostgreSQL CHECK constraint violation',
};

export function mapPostgresCheckViolation(
  err: unknown,
  context: DbErrorLogContext = {},
): MappedDbError | null {
  if (!hasPostgresSqlState(err, '23514')) {
    return null;
  }

  const message = extractErrorMessage(err as DatabaseErrorLike);
  const matched =
    CHECK_VIOLATION_RULES.find((rule) => rule.matches(message)) ?? FALLBACK_CHECK_VIOLATION;

  logger.warn(
    {
      code: matched.mapped.code,
      pilotId: context.pilotId ?? null,
      milestoneId: context.milestoneId ?? null,
      actorId: context.actorId ?? null,
      pgCode: '23514',
    },
    matched.logMessage,
  );

  return matched.mapped;
}

export function mapDatabaseError(
  err: unknown,
  context: DbErrorLogContext = {},
): MappedDbError | null {
  if (hasPostgresSqlState(err, '42501')) {
    return {
      statusCode: 403,
      code: 'FORBIDDEN',
      message: 'You do not have permission to perform this action',
    };
  }

  if (isPrismaNotFound(err)) {
    return {
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Resource not found or access denied',
    };
  }

  return mapPostgresCheckViolation(err, context);
}
