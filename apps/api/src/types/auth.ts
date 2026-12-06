import type { UserRole } from '@prisma/client';

export interface AuthUser {
  sub: string; // Internal Prisma User.id (keeps existing pilot/audit queries intact)
  supabaseUserId: string; // Supabase auth.users.id
  email: string;
  role: UserRole;
  organizationId: string | null;
}

export interface CachedPermissions {
  permissions: Set<string>;
  expiresAt: number;
}
