import { ROLES } from '@pilotpulse/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { requireDashboardUser } from '@/lib/supabase/auth-server';

export default async function AdminDashboardPage() {
  const user = await requireDashboardUser(ROLES.ADMIN);

  return (
    <DashboardShell
      title="Admin Control Plane"
      subtitle="Monitor 48-hour curation SLAs, match scores, organizations, and audit logs."
      email={user.email}
      fullName={user.fullName}
      role={user.role}
    />
  );
}
