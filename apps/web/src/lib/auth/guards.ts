import { requireDashboardUser } from '@/lib/supabase/auth-server';
import type { UserProfileSummary, UserRole } from '@/types/auth';

/**
 * Shared Server Component / Layout auth & role guard.
 * Verifies the user via Supabase `getUser()`, checks `public.users.role`,
 * and redirects unauthenticated or mismatched roles to their mapped portal.
 */
export async function requireRoleSession(allowedRole: UserRole): Promise<UserProfileSummary> {
  return requireDashboardUser(allowedRole);
}
