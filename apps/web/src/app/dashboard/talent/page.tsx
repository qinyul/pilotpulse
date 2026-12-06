import { redirect } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export default async function TalentDashboardPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?returnTo=%2Fdashboard%2Ftalent');
  }

  const { data: profile } = await supabase
    .from('users')
    .select('full_name, email')
    .eq('supabase_user_id', user.id)
    .maybeSingle();

  return (
    <DashboardShell
      title="Talent Portal"
      subtitle="Manage your skills, availability, active pilot assignments, and logged hours."
      email={profile?.email ?? user.email ?? ''}
      fullName={profile?.full_name ?? null}
      role="TALENT"
    />
  );
}
