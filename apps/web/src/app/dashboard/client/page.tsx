import { ROLES } from '@pilotpulse/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { PilotIntakeForm } from '@/components/PilotIntakeForm';
import { requireDashboardUser } from '@/lib/supabase/auth-server';

export default async function ClientDashboardPage() {
  const user = await requireDashboardUser(ROLES.CLIENT);

  return (
    <DashboardShell
      title="Client Portal"
      subtitle="Submit pilot requests, track curation SLAs, and review matched talent."
      email={user.email}
      fullName={user.fullName}
      role={user.role}
    >
      <PilotIntakeForm />
    </DashboardShell>
  );
}
