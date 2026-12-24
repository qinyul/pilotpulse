import { ROLES } from '@pilotpulse/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { PilotIntakeForm } from '@/components/PilotIntakeForm';
import { ClientPilotTracker } from '@/features/client-tracker/components/ClientPilotTracker';
import { requireDashboardUser } from '@/lib/supabase/auth-server';

export default async function ClientDashboardPage() {
  const user = await requireDashboardUser(ROLES.CLIENT);

  return (
    <DashboardShell
      title="Client Portal"
      subtitle="Track live pilots, billable cap burn, curation SLAs, and deliverable approvals."
      email={user.email}
      fullName={user.fullName}
      role={user.role}
    >
      <div className="space-y-10">
        <ClientPilotTracker />

        <section id="pilot-intake-section" className="border-t border-slate-200 pt-8">
          <PilotIntakeForm />
        </section>
      </div>
    </DashboardShell>
  );
}
