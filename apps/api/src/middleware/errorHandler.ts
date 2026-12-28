import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { mapDatabaseError } from '../lib/dbErrorMapper';
import { logger } from '../lib/logger';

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

function isZodError(err: unknown): err is ZodError {
  return (
    err instanceof ZodError ||
    (err instanceof Error &&
      err.name === 'ZodError' &&
      typeof (err as Partial<ZodError>).flatten === 'function')
  );
}

function paramString(val: unknown): string | undefined {
  return typeof val === 'string' ? val : undefined;
}

export function errorHandler(
  err: unknown,
  req: Request,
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

  const mappedDbError = mapDatabaseError(err, {
    pilotId:
      paramString(req.params?.pilotId) ??
      (req.baseUrl?.includes('/pilots') ? paramString(req.params?.id) : undefined),
    milestoneId:
      paramString(req.params?.milestoneId) ??
      (req.baseUrl?.includes('/milestones') ? paramString(req.params?.id) : undefined),
    actorId: req.user?.sub,
  });

  if (mappedDbError) {
    res.status(mappedDbError.statusCode).json({
      error: {
        code: mappedDbError.code,
        message: mappedDbError.message,
      },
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
