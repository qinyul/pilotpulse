import { ROLES } from '@pilotpulse/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { requireDashboardUser } from '@/lib/supabase/auth-server';

export default async function TalentDashboardPage() {
  const user = await requireDashboardUser(ROLES.TALENT);

  return (
    <DashboardShell
      title="Talent Portal"
      subtitle="Manage your skills, availability, active pilot assignments, and logged hours."
      email={user.email}
      fullName={user.fullName}
      role={user.role}
    />
  );
}
