import type { ReactNode } from 'react';
import Link from 'next/link';
import { FRONTEND_ROUTES, ROLES } from '@pilotpulse/shared';
import { SignOutButton } from '@/components/SignOutButton';
import { requireRoleSession } from '@/lib/auth/guards';

export default async function AdminDashboardLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const user = await requireRoleSession(ROLES.ADMIN);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-4">
            <Link
              href={FRONTEND_ROUTES.protected.admin_dashboard}
              className="text-lg font-bold tracking-tight text-slate-900"
            >
              PilotPulse
            </Link>
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
              {user.role}
            </span>
            <nav aria-label="Admin navigation" className="ml-2 flex items-center gap-4 text-sm">
              <Link
                href={FRONTEND_ROUTES.protected.admin_dashboard}
                className="font-medium text-slate-700 hover:text-slate-900"
              >
                Curation Queue
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right text-sm">
              {user.fullName && <p className="font-medium text-slate-900">{user.fullName}</p>}
              <p className="text-slate-600">{user.email}</p>
            </div>
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
    </div>
  );
}
