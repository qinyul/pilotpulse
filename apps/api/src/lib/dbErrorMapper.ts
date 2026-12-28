import { ERROR_CODES } from '@pilotpulse/shared';
import { logger } from './logger';
import type {
  DatabaseErrorLike,
  DbErrorLogContext,
  MappedDbError,
} from '../types/database';

function extractErrorMessage(err: DatabaseErrorLike): string {
  const parts: string[] = [];
  if (typeof err.message === 'string') parts.push(err.message);
  const metaMessage = (err.meta as { message?: unknown } | undefined)?.message;
  if (typeof metaMessage === 'string') parts.push(metaMessage);
  return parts.join(' ');
}

export function isPostgres23514(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const dbErr = err as DatabaseErrorLike;

  if (dbErr.code === '23514') return true;
  if (dbErr.meta?.code === '23514') return true;
  if (dbErr.meta?.driverAdapterError?.cause?.originalCode === '23514') return true;
  if (dbErr.code === 'P2010' && /\b23514\b/.test(extractErrorMessage(dbErr))) return true;
  if (/\b23514\b/.test(extractErrorMessage(dbErr))) return true;

  return false;
}

export function mapPostgresCheckViolation(
  err: unknown,
  context: DbErrorLogContext = {},
): MappedDbError | null {
  if (!isPostgres23514(err)) {
    return null;
  }

  const dbErr = err as DatabaseErrorLike;
  const message = extractErrorMessage(dbErr);

  if (/Total billable logged hours.*would exceed pilot hours_cap/i.test(message)) {
    const mapped: MappedDbError = {
      statusCode: 409,
      code: ERROR_CODES.pilot_hours_cap_exceeded,
      message: 'Total billable logged hours would exceed the pilot contracted hours cap.',
    };
    logger.warn(
      {
        code: mapped.code,
        pilotId: context.pilotId ?? null,
        milestoneId: context.milestoneId ?? null,
        actorId: context.actorId ?? null,
        pgCode: '23514',
      },
      'PostgreSQL trigger rejected billable hours exceeding pilot hours_cap',
    );
    return mapped;
  }

  if (/Cannot lower pilot hours_cap.*below already logged billable hours/i.test(message)) {
    const mapped: MappedDbError = {
      statusCode: 409,
      code: ERROR_CODES.pilot_hours_cap_below_logged,
      message: 'Cannot lower pilot hours cap below already logged billable hours.',
    };
    logger.warn(
      {
        code: mapped.code,
        pilotId: context.pilotId ?? null,
        milestoneId: context.milestoneId ?? null,
        actorId: context.actorId ?? null,
        pgCode: '23514',
      },
      'PostgreSQL trigger rejected pilot hours_cap underflow',
    );
    return mapped;
  }

  const fallback: MappedDbError = {
    statusCode: 400,
    code: 'CHECK_CONSTRAINT_VIOLATION',
    message: 'Input violates a database integrity constraint',
  };
  logger.warn(
    {
      code: fallback.code,
      pilotId: context.pilotId ?? null,
      milestoneId: context.milestoneId ?? null,
      actorId: context.actorId ?? null,
      pgCode: '23514',
    },
    'PostgreSQL CHECK constraint violation',
  );
  return fallback;
}
