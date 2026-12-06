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
