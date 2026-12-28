import type { Prisma } from '@prisma/client';

export type PrismaTransactionClient = Prisma.TransactionClient;

export interface DatabaseErrorLike {
  code?: unknown;
  meta?: {
    code?: unknown;
    driverAdapterError?: {
      cause?: {
        originalCode?: unknown;
      };
    };
  };
  message?: unknown;
}

export interface MappedDbError {
  statusCode: number;
  code: string;
  message: string;
}

export interface DbErrorLogContext {
  pilotId?: string;
  milestoneId?: string;
  actorId?: string;
}
