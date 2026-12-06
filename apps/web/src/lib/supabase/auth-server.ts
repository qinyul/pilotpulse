import { redirect } from 'next/navigation';
import { getRoleDashboardPath, isValidUserRole } from '@/lib/routing';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { UserProfileSummary, UserRole } from '@/types/auth';

/**
 * Defense-in-depth Server Component auth & role guard.
 * Verifies the user via Supabase `getUser()`, loads `role` from `public.users`,
 * and redirects if unauthenticated, unprovisioned, or visiting a portal outside their role.
 */
export async function requireDashboardUser(
  expectedRole: UserRole,
): Promise<UserProfileSummary> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const expectedPath = getRoleDashboardPath(expectedRole);
  if (!user) {
    redirect(`/login?returnTo=${encodeURIComponent(expectedPath)}`);
  }

  const { data: profile } = await supabase
    .from('users')
    .select('role, full_name, email')
    .eq('supabase_user_id', user.id)
    .maybeSingle();

  if (!profile || !isValidUserRole(profile.role)) {
    redirect('/login?error=profile_not_provisioned');
  }

  if (profile.role !== expectedRole) {
    redirect(getRoleDashboardPath(profile.role));
  }

  return {
    email: profile.email ?? user.email ?? '',
    fullName: profile.full_name ?? null,
    role: profile.role,
  };
}
