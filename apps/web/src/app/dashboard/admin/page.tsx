import { redirect } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export default async function AdminDashboardPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?returnTo=%2Fdashboard%2Fadmin');
  }

  const { data: profile } = await supabase
    .from('users')
    .select('full_name, email')
    .eq('supabase_user_id', user.id)
    .maybeSingle();

  return (
    <DashboardShell
      title="Admin Control Plane"
      subtitle="Monitor 48-hour curation SLAs, match scores, organizations, and audit logs."
      email={profile?.email ?? user.email ?? ''}
      fullName={profile?.full_name ?? null}
      role="ADMIN"
    />
  );
}
