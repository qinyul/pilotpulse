import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from '../lib/logger';
import type { DatabaseErrorLike } from '../types/database';

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

function hasPostgresSqlState(err: unknown, sqlState: string): boolean {
  if (!err || typeof err !== 'object') return false;
  const dbErr = err as DatabaseErrorLike;

  if (dbErr.code === sqlState) return true;
  if (dbErr.meta?.code === sqlState) return true;
  if (dbErr.meta?.driverAdapterError?.cause?.originalCode === sqlState) return true;
  if (
    typeof dbErr.message === 'string' &&
    new RegExp(`\\b${sqlState}\\b`).test(dbErr.message)
  ) {
    return true;
  }

  return false;
}

function isPostgresInsufficientPrivilege(err: unknown): boolean {
  return hasPostgresSqlState(err, '42501');
}

function isPostgresCheckViolation(err: unknown): boolean {
  return hasPostgresSqlState(err, '23514');
}

function isPrismaNotFound(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as DatabaseErrorLike).code === 'P2025';
}

function isZodError(err: unknown): err is ZodError {
  return (
    err instanceof ZodError ||
    (err instanceof Error &&
      err.name === 'ZodError' &&
      typeof (err as Partial<ZodError>).flatten === 'function')
  );
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (isZodError(err)) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.flatten().fieldErrors,
      },
    });
    return;
  }

  if (isPostgresCheckViolation(err)) {
    res.status(400).json({
      error: {
        code: 'CHECK_CONSTRAINT_VIOLATION',
        message: 'Input violates a database integrity constraint',
      },
    });
    return;
  }

  if (isPostgresInsufficientPrivilege(err)) {
    res.status(403).json({
      error: 'FORBIDDEN',
      message: 'You do not have permission to perform this action',
    });
    return;
  }

  if (isPrismaNotFound(err)) {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: 'Resource not found or access denied',
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  logger.error({ err }, 'Unhandled application error');
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
    },
  });
}
