import { PrismaClient } from '@prisma/client';
import type { PrismaTransactionClient } from '../types/database';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Executes user-initiated Prisma queries inside a transaction scoped to the
 * caller's Supabase identity and PostgreSQL `authenticated` role.
 *
 * Uses transaction-local `set_config(..., true)` and `SET LOCAL ROLE` so RLS
 * context never leaks across pooled connections.
 */
export async function withUserRls<T>(
  supabaseUserId: string,
  fn: (tx: PrismaTransactionClient) => Promise<T>,
): Promise<T> {
  const claims = JSON.stringify({
    sub: supabaseUserId,
    role: 'authenticated',
  });

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('request.jwt.claims', ${claims}, true)`;
    await tx.$executeRawUnsafe('SET LOCAL ROLE authenticated');
    return fn(tx);
  });
}
